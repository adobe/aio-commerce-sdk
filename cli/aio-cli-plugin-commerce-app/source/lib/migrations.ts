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

import { ProjectDraft } from "@adobe/aio-cli-lib-commerce/project";
import * as v from "valibot";
import { isMap, isScalar } from "yaml";

import { APP_CONFIG_PATH } from "#lib/files";
import { extensionIncludes } from "#lib/sync/app-config";
import { COMMAND_SEPARATOR, splitCommands } from "#lib/sync/command-chain";
import { getPairKey } from "#lib/sync/ext-config";

import type { CommandError } from "@adobe/aio-cli-lib-commerce";
import type { Document, YAMLMap } from "yaml";

/** What each hook command of the `aio-commerce-lib-app` binary runs. */
const BIN_HOOKS = "aio-commerce-lib-app hooks";

/** The `postinstall` command of the `aio-commerce-lib-app` binary. */
const BIN_POSTINSTALL = "aio-commerce-lib-app hooks postinstall";

/** What each generate command of the `aio-commerce-lib-app` binary runs. */
const BIN_GENERATE = "aio-commerce-lib-app generate";

/** The runtime package of the actions lib-app generates. */
const GENERATED_PACKAGE = "app-management";

/** The action inputs that the `include-ims-credentials` annotation replaced. */
const IMS_CREDENTIAL_INPUTS = [
  "AIO_COMMERCE_AUTH_IMS_CLIENT_ID",
  "AIO_COMMERCE_AUTH_IMS_CLIENT_SECRETS",
  "AIO_COMMERCE_AUTH_IMS_TECHNICAL_ACCOUNT_ID",
  "AIO_COMMERCE_AUTH_IMS_TECHNICAL_ACCOUNT_EMAIL",
  "AIO_COMMERCE_AUTH_IMS_ORG_ID",
  "AIO_COMMERCE_AUTH_IMS_SCOPES",
];

/** A one-time rewrite of the files of an app project that the `aio-commerce-lib-app` binary set up. */
export type Migration = {
  /** The name `migrate` prints for it. */
  name: string;

  /** What it did, for people. */
  done: string;

  /** What it would do, for `--dry-run`. */
  planned: string;

  /** Rewrites the old state it finds in the project's files, in the draft. */
  migrate: (files: ProjectDraft) => Promise<void>;
};

/**
 * Replaces each command of an `&&` command chain that contains `text` with `replacement`, or drops
 * it without a replacement. A chain without such a command comes back as it is.
 *
 * @param chain - The command chain.
 * @param text - What the commands to replace contain.
 * @param replacement - The command that replaces them.
 */
function replaceCommands(chain: string, text: string, replacement?: string) {
  const commands = splitCommands(chain);

  if (!commands.some((command) => command.includes(text))) {
    return chain;
  }

  const replaced = commands
    .map((command) => (command.includes(text) ? replacement : command))
    .filter((command) => command !== undefined);

  return [...new Set(replaced)].join(COMMAND_SEPARATOR);
}

/**
 * Replaces each hook command of the binary in the `hooks` map of `owner` with the plugin's command
 * for the same hook and extension point.
 *
 * @param owner - An `ext.config.yaml`, or an extension point's entry in `app.config.yaml`.
 * @param extensionPointId - The extension point the hooks belong to.
 */
function moveHooks(owner: Document | YAMLMap, extensionPointId: string) {
  const hooks = owner.get("hooks");

  if (!isMap(hooks)) {
    return;
  }

  for (const pair of hooks.items) {
    const chain = isScalar(pair.value) ? pair.value.value : pair.value;

    if (!v.is(v.string(), chain)) {
      continue;
    }

    const hook = getPairKey(pair);
    const moved = replaceCommands(
      chain,
      BIN_HOOKS,
      `aio commerce app hooks ${hook} --extension ${extensionPointId}`,
    );

    if (moved !== chain) {
      hooks.set(pair.key, moved);
    }
  }
}

/**
 * Moves the hooks of each extension point, in its `ext.config.yaml` or in its entry in
 * `app.config.yaml`, from the binary to the plugin's hook commands.
 */
async function moveHookCommands(files: ProjectDraft) {
  const includes = await files.editYaml(APP_CONFIG_PATH, (doc) => {
    const extensions = doc.get("extensions");

    if (isMap(extensions)) {
      for (const pair of extensions.items) {
        if (isMap(pair.value)) {
          moveHooks(pair.value, getPairKey(pair));
        }
      }
    }

    return extensionIncludes(doc);
  });

  for (const { id, include } of includes) {
    if (include !== undefined) {
      // biome-ignore lint/performance/noAwaitInLoops: The edits share one draft, which reads each file once.
      await files.editYaml(include, (doc) => moveHooks(doc, id));
    }
  }
}

/**
 * Removes the IMS credential inputs and `LOG_LEVEL: $LOG_LEVEL` from each generated action of an
 * `ext.config.yaml`, and each `inputs` map left empty.
 *
 * @param doc - The `ext.config.yaml`.
 */
function removeActionInputs(doc: Document) {
  const actions = doc.getIn([
    "runtimeManifest",
    "packages",
    GENERATED_PACKAGE,
    "actions",
  ]);

  if (!isMap(actions)) {
    return;
  }

  for (const { value: action } of actions.items) {
    const inputs = isMap(action) ? action.get("inputs") : undefined;

    if (!(isMap(action) && isMap(inputs))) {
      continue;
    }

    for (const input of IMS_CREDENTIAL_INPUTS) {
      inputs.delete(input);
    }

    if (inputs.get("LOG_LEVEL") === "$LOG_LEVEL") {
      inputs.delete("LOG_LEVEL");
    }

    if (inputs.items.length === 0) {
      action.delete("inputs");
    }
  }
}

/**
 * Removes the inputs of the generated actions that lib-app now sets another way: the IMS
 * credentials, which the `include-ims-credentials` annotation gives, and `LOG_LEVEL: $LOG_LEVEL`,
 * which the package gives.
 */
async function removeReplacedInputs(files: ProjectDraft) {
  const includes = await files.editYaml(APP_CONFIG_PATH, extensionIncludes);

  for (const { include } of includes) {
    if (include !== undefined) {
      // biome-ignore lint/performance/noAwaitInLoops: The edits share one draft, which reads each file once.
      await files.editYaml(include, removeActionInputs);
    }
  }
}

/** Removes the binary's command from the `postinstall` script, and the script when it is left empty. */
async function removePostinstall(files: ProjectDraft) {
  await files.editPackageJson((pkg) => {
    const { scripts } = pkg;

    if (scripts?.postinstall === undefined) {
      return;
    }

    const kept = replaceCommands(scripts.postinstall, BIN_POSTINSTALL);

    if (kept === "") {
      // biome-ignore lint/performance/noDelete: The script must leave package.json, not stay as undefined.
      delete scripts.postinstall;
    } else {
      scripts.postinstall = kept;
    }
  });
}

/** Replaces the binary's generate commands in the `package.json` scripts with `aio commerce app sync`. */
async function replaceGenerateScripts(files: ProjectDraft) {
  await files.editPackageJson(({ scripts = {} }) => {
    for (const [name, script] of Object.entries(scripts)) {
      if (script !== undefined) {
        scripts[name] = replaceCommands(
          script,
          BIN_GENERATE,
          "aio commerce app sync",
        );
      }
    }
  });
}

/** The migrations of the project's files, in the order `migrate` runs them. */
export const MIGRATIONS: Migration[] = [
  {
    done: "Moved the hooks to `aio commerce app hooks`",
    migrate: moveHookCommands,
    name: "hook-commands",
    planned: "Would move the hooks to `aio commerce app hooks`",
  },
  {
    done: "Removed the AIO_COMMERCE_AUTH_IMS_* and LOG_LEVEL inputs that lib-app no longer gives its actions",
    migrate: removeReplacedInputs,
    name: "action-inputs",
    planned:
      "Would remove the AIO_COMMERCE_AUTH_IMS_* and LOG_LEVEL inputs that lib-app no longer gives its actions",
  },
  {
    done: "Removed `aio-commerce-lib-app hooks postinstall` from the postinstall script",
    migrate: removePostinstall,
    name: "postinstall",
    planned:
      "Would remove `aio-commerce-lib-app hooks postinstall` from the postinstall script",
  },
  {
    done: "Replaced `aio-commerce-lib-app generate` with `aio commerce app sync` in the package.json scripts",
    migrate: replaceGenerateScripts,
    name: "npm-scripts",
    planned:
      "Would replace `aio-commerce-lib-app generate` with `aio commerce app sync` in the package.json scripts",
  },
];

/**
 * Finds the migrations whose old state the project at `root` has, without writing anything. Each
 * one reads the files as they are, not as the migrations before it would leave them.
 *
 * @param root - The project root.
 *
 * @returns Each migration that would change something, with the paths of the files it would change.
 * @throws A {@link CommandError} If a file a migration reads is not valid YAML or JSON.
 */
export async function findMigrations(root: string) {
  const migrations = await Promise.all(
    MIGRATIONS.map(async (migration) => {
      const files = new ProjectDraft(root);
      await migration.migrate(files);
      return { ...migration, paths: files.changes().map(({ path }) => path) };
    }),
  );

  return migrations.filter(({ paths }) => paths.length > 0);
}
