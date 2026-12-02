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

import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { stringifyError } from "@adobe/aio-commerce-lib-core/error";
import { build } from "esbuild";

import { CommandError } from "#base/error";
import { formatList, value } from "#output/style";
import {
  ENCRYPTION_KEY_ENV_VAR,
  ensureEncryptionKey,
} from "#project/encryption-key";
import { ProjectFiles } from "#project/files";
import { describeProject, loadLibConfig } from "#project/lib-app";
import {
  detectPackageManager,
  INSTALLED_MESSAGE,
  installDeclared,
  installingMessage,
  isInstalled,
} from "#project/package-manager";
import { APP_CONFIG_PATH } from "#sync/app-config";
import { neededPackageNames, PACKAGE_JSON_PATH } from "#sync/package-json";
import { reconcileProject } from "#sync/reconcile";
import { TYPESCRIPT_WEBPACK_CONFIG } from "#sync/webpack";

import type {
  AfterSync,
  PackageNeeds,
} from "@adobe/aio-commerce-lib-app/project";
import type { LogMessageOptions } from "@clack/prompts";
import type { FileChange } from "#project/files";
import type { ProjectPackageManager } from "#project/package-manager";
import type { Reconciliation } from "#sync/reconcile";

/** Prints a step of a sync for people. */
export type SyncReport = (
  message: string,
  level: "info" | "step" | "success" | "warn",
  options?: LogMessageOptions,
) => void;

/** The packages that `needs` names and the project doesn't resolve at the range `package.json` declares. */
async function findMissingPackages(root: string, needs: PackageNeeds[]) {
  const pkg = JSON.parse(
    await readFile(join(root, PACKAGE_JSON_PATH), "utf-8"),
  );

  const declared: Record<string, string> = {
    ...pkg.devDependencies,
    ...pkg.dependencies,
  };

  const names = neededPackageNames(needs);

  const installed = await Promise.all(
    names.map(
      async (name) => await isInstalled(root, name, declared[name] ?? "*"),
    ),
  );

  return names.filter((_, index) => !installed[index]);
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

/** The headline of each kind of change, as the deprecated lib-app binary worded it. */
const CHANGE_HEADLINES = {
  created: (count: number) => `Created ${count} file(s)`,
  deleted: (count: number) => `Removed ${count} stale file(s)`,
  generated: (count: number) => `Generated ${count} file(s)`,
  updated: (count: number) => `Updated ${count} file(s)`,
};

function changeKind(
  { after, before, path }: FileChange,
  generated: Record<string, string>,
) {
  if (Object.hasOwn(generated, path)) {
    return "generated";
  }

  return (
    (before === undefined && "created") ||
    (after === undefined && "deleted") ||
    "updated"
  );
}

function reportChanges(
  changes: FileChange[],
  generated: Record<string, string>,
  reconciliation: Pick<Reconciliation, "reorderedExtensions" | "webpack">,
  report: SyncReport,
) {
  const { reorderedExtensions, webpack } = reconciliation;

  if (reorderedExtensions) {
    report(
      `The extension points in ${APP_CONFIG_PATH} were reordered to ensure an upgrade works reliably. This is a one-off change.`,
      "warn",
    );
  }

  for (const kind of ["generated", "created", "updated", "deleted"] as const) {
    const paths = changes.flatMap((change) =>
      changeKind(change, generated) === kind ? [change.path] : [],
    );

    if (paths.length > 0) {
      report(
        `${CHANGE_HEADLINES[kind](paths.length)}\n${formatList(paths)}`,
        "success",
      );
    }
  }

  if (webpack.status === "manual") {
    report(
      `${webpack.path} doesn't export an object literal, so sync can't add the rule that compiles TypeScript actions. Make sure it compiles .ts files, as this config does:\n\n${TYPESCRIPT_WEBPACK_CONFIG}`,
      "warn",
    );
  }
}

async function installMissing(
  root: string,
  packageManager: ProjectPackageManager,
  needs: PackageNeeds[],
  report: SyncReport,
) {
  const missing = await findMissingPackages(root, needs);

  if (missing.length > 0) {
    report(installingMessage(packageManager, missing), "step");

    installDeclared(packageManager, root);

    report(INSTALLED_MESSAGE, "success");
  }

  return missing;
}

/**
 * Moves the project to what its app config needs, with the project's own lib-app: writes the
 * files, installs the packages they declare and runs the work that follows.
 *
 * @param options.scope - The extension point a hook runs for. See {@link reconcileProject}.
 * @param options.report - Prints a step for people.
 */
export async function syncProject(
  root: string,
  options: { report: SyncReport; scope?: string },
) {
  const { description } = await describeProject(root);

  const packageManager = await detectPackageManager(root);

  const files = new ProjectFiles(root);

  const reconciliation = await reconcileProject(files, description, {
    packageManager,
    scope: options.scope,
  });

  const changes = files.changes();

  await files.commit();

  reportChanges(
    changes,
    description.files.generated,
    reconciliation,
    options.report,
  );

  const installed = await installMissing(
    root,
    packageManager,
    reconciliation.packageNeeds,
    options.report,
  );

  const { bundleAppConfig: bundle, encryptionKey } = description.after;

  if (bundle) {
    await bundleAppConfig(root, bundle);
  }

  const createdKey =
    encryptionKey && (await ensureEncryptionKey(root, loadLibConfig(root)));

  if (createdKey) {
    options.report(
      `Added a new ${value(ENCRYPTION_KEY_ENV_VAR)} to .env`,
      "success",
      installed.length > 0 ? { spacing: 0 } : undefined,
    );
  }

  return {
    changes,
    createdKey,
    description,
    installed,
    webpack: reconciliation.webpack,
  };
}
