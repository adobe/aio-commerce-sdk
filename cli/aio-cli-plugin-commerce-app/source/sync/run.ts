/*
 * Copyright 2026 Adobe. All rights reserved.
 * This file is licensed to you under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software distributed under
 * the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR REPRESENTATIONS
 * OF ANY KIND, either express or implied. See the License for the specific language
 * governing permissions and limitations under the License.
 */

import { stringifyError } from "@adobe/aio-commerce-lib-core/error";
import {
  detectPackageManager,
  getPackageDependencyInstallPlan,
  getProjectInstallCommand,
} from "@aio-commerce-sdk/scripting-utils/project";
import { build } from "esbuild";

import { CommandError } from "#base/error";
import { formatTree, value } from "#output/style";
import {
  ENCRYPTION_KEY_ENV_VAR,
  ensureEncryptionKey,
} from "#project/encryption-key";
import { ProjectFiles, readPackageJson } from "#project/files";
import { describeProject, loadLibConfig } from "#project/lib-app";
import { installPackages } from "#project/package-manager";
import { APP_CONFIG_PATH } from "#sync/app-config";
import { neededPackageNames } from "#sync/package-json";
import { reconcileProject } from "#sync/reconcile";
import { TYPESCRIPT_WEBPACK_CONFIG } from "#sync/webpack";

import type {
  AfterSync,
  PackageNeeds,
} from "@adobe/aio-commerce-lib-app/project";
import type { Log } from "#output/log";
import type { FileChange } from "#project/files";
import type { Reconciliation } from "#sync/reconcile";

/** The packages that `needs` names and the project doesn't resolve at the range `package.json` declares. */
async function findMissingPackages(root: string, needs: PackageNeeds[]) {
  const pkg = await readPackageJson(root);
  const declared = { ...pkg?.devDependencies, ...pkg?.dependencies };

  const { incompatible, missing } = await getPackageDependencyInstallPlan(
    neededPackageNames(needs).map((name) => ({
      name,
      version: declared[name] ?? "*",
    })),
    root,
  );

  return [...missing, ...incompatible].map(({ name }) => name);
}

/** Bundles the TypeScript app config into the module the generated actions import. */
async function bundleAppConfig(
  root: string,
  { entry, outfile }: NonNullable<AfterSync["bundleAppConfig"]>,
) {
  try {
    await build({
      absWorkingDir: root,
      bundle: true,
      entryPoints: [entry],
      format: "esm",
      logLevel: "silent",
      outfile,
      packages: "external",
      platform: "node",
      target: "node22",
    });
  } catch (error) {
    throw new CommandError(
      {
        code: "bundle-failed",
        hint: `Fix ${entry} so it compiles, then run the command again.`,
        message: `${entry} can't be bundled into ${outfile}. ${stringifyError(error)}`,
      },
      { cause: error },
    );
  }
}

function changeKind(
  { after, before, path }: FileChange,
  generated: Record<string, string>,
) {
  if (Object.hasOwn(generated, path)) {
    return "generated";
  }

  if (before === undefined) {
    return "created";
  }

  return after === undefined ? "deleted" : "updated";
}

/** Prints the changes for people, with the headlines the deprecated lib-app binary printed. */
function reportChanges(
  changes: FileChange[],
  generated: Record<string, string>,
  reconciliation: Reconciliation,
  log: Log,
) {
  const { reorderedExtensions, webpack } = reconciliation;

  if (reorderedExtensions) {
    log.warn(
      `The extension points in ${APP_CONFIG_PATH} were reordered to ensure an upgrade works reliably. This is a one-off change.`,
    );
  }

  const groups = Object.groupBy(changes, (change) =>
    changeKind(change, generated),
  );

  const reports = [
    ["Generated", "file(s)", groups.generated],
    ["Created", "file(s)", groups.created],
    ["Updated", "file(s)", groups.updated],
    ["Removed", "stale file(s)", groups.deleted],
  ] as const;

  for (const [verb, noun, group = []] of reports) {
    if (group.length > 0) {
      const paths = group.map(({ path }) => path);
      log.success(`${verb} ${paths.length} ${noun}\n${formatTree(paths)}`);
    }
  }

  if (webpack.status === "missing") {
    log.warn(
      `${webpack.path} has no rule that compiles TypeScript actions that sync can find, and sync never edits it. Make sure it compiles .ts files, as this config does:\n\n${TYPESCRIPT_WEBPACK_CONFIG.trimEnd()}`,
    );
  }
}

/**
 * Updates the project with what its app config needs, with the project's own lib-app: writes the
 * files, installs the packages they declare and runs the work that follows.
 *
 * @param root - The project root.
 * @param options.scope - The extension point a hook runs for. See {@link reconcileProject}.
 * @param options.log - Where it prints each step for people.
 * @returns The changed files, the project's description, and how the webpack build compiles
 * TypeScript actions.
 */
export async function syncProject(
  root: string,
  options: { log: Log; scope?: string },
) {
  const { log, scope } = options;
  const description = await describeProject(root);
  const packageManager = await detectPackageManager(root);
  const files = new ProjectFiles(root);
  const reconciliation = await reconcileProject(files, description, {
    packageManager,
    scope,
  });

  const changes = files.changes();
  await files.commit();

  reportChanges(changes, description.files.generated, reconciliation, log);

  const missing = await findMissingPackages(root, reconciliation.packageNeeds);

  if (missing.length > 0) {
    await installPackages(
      root,
      packageManager,
      missing,
      getProjectInstallCommand(packageManager),
      log,
    );
  }

  const { bundleAppConfig: bundle, encryptionKey } = description.after;

  if (bundle) {
    await bundleAppConfig(root, bundle);
  }

  if (encryptionKey && (await ensureEncryptionKey(root, loadLibConfig(root)))) {
    log.success(`Added a new ${value(ENCRYPTION_KEY_ENV_VAR)} to .env`);
  }

  return { changes, description, webpack: reconciliation.webpack };
}
