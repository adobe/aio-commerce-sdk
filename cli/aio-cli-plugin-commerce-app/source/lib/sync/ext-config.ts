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

import { CommandError } from "@adobe/aio-cli-lib-commerce";
import { ensureYamlNode } from "@adobe/aio-cli-lib-commerce/project";
import * as v from "valibot";
import { isMap, isScalar, YAMLMap, YAMLSeq } from "yaml";

import {
  appendCommand,
  COMMAND_SEPARATOR,
  splitCommands,
} from "#lib/sync/command-chain";

import type {
  ActionNeeds,
  ExtensionNeeds,
  ObsoleteInput,
  RuntimePackageNeeds,
} from "@adobe/aio-commerce-lib-app/project";
import type { Document, Pair } from "yaml";

/** A hook that runs a script file instead of a command. */
const SCRIPT_HOOK = /^\S+\.[cm]?[jt]s$/u;

/**
 * Reads the `inputs` map of an action or package definition into a plain object, so a sync keeps
 * the inputs the user added.
 *
 * @param existing - The action or package definition, when it exists.
 */
function getExistingInputs(existing?: YAMLMap) {
  const inputs = existing?.get("inputs");

  if (!isMap(inputs)) {
    return {};
  }

  return Object.fromEntries(
    inputs.items.map((item) => [
      String(item.key),
      isScalar(item.value) ? item.value.value : item.value,
    ]),
  );
}

/**
 * Reads a string field of a YAML map, so a sync keeps a value the user set, such as `runtime`.
 *
 * @param key - The field to read.
 * @param existing - The map, when it exists.
 */
function getExistingString(key: string, existing?: YAMLMap) {
  const value = existing?.get(key);
  return typeof value === "string" ? value : undefined;
}

/**
 * Reads the key of a YAML map entry as a string.
 *
 * @param pair - The entry, whose key may be a scalar node or a plain value.
 */
export function getPairKey(pair: Pair) {
  return String(isScalar(pair.key) ? pair.key.value : pair.key);
}

/**
 * Removes the commands that contain one of `obsolete` from every hook in the `hooks` map of
 * `owner`. A hook left without commands is removed unless it is in `keep`, and an empty `hooks` map
 * is removed too.
 *
 * @param owner - An `ext.config.yaml`, or an extension point's entry in `app.config.yaml`.
 * @param obsolete - The texts that mark a command as obsolete.
 * @param keep - The hooks to keep, even without commands.
 */
export function removeObsoleteHookCommands(
  owner: Document | YAMLMap,
  obsolete: string[],
  keep: string[] = [],
) {
  const hooks = owner.get("hooks");

  if (!isMap(hooks) || obsolete.length === 0) {
    return;
  }

  let changed = false;

  for (const pair of [...hooks.items]) {
    const value = isScalar(pair.value) ? pair.value.value : pair.value;

    if (!v.is(v.string(), value)) {
      continue;
    }

    const commands = splitCommands(value);
    const kept = commands.filter(
      (command) => !obsolete.some((text) => command.includes(text)),
    );

    if (kept.length === commands.length) {
      continue;
    }

    changed = true;
    const name = getPairKey(pair);

    if (kept.length === 0 && !keep.includes(name)) {
      hooks.delete(pair.key);
    } else {
      hooks.set(pair.key, kept.join(COMMAND_SEPARATOR));
    }
  }

  if (changed && hooks.items.length === 0) {
    owner.delete("hooks");
  }
}

/**
 * Adds each hook command to the chain the hook already runs.
 *
 * @throws A {@link CommandError} If a hook runs a script file, which a command can't join.
 */
function setHooks(doc: Document, path: string, hooks: Record<string, string>) {
  const names = Object.keys(hooks);

  if (names.length === 0) {
    return;
  }

  const map = ensureYamlNode(doc, ["hooks"], new YAMLMap(), {
    blankLineBefore: true,
    comment: `The [${names.join(", ")}] hooks run the aio commerce app plugin. Do not remove them.`,
  });

  for (const [name, command] of Object.entries(hooks)) {
    const current = (getExistingString(name, map) ?? "").trim();

    if (SCRIPT_HOOK.test(current)) {
      throw new CommandError({
        code: "hook-conflict",
        hint: `Turn the hook into a command, such as \`node ${current}\`, so \`${command}\` can join it.`,
        message: `The ${name} hook in ${path} runs a script file.`,
      });
    }

    map.set(name, appendCommand(current, command));
  }
}

/** Sets the exact `workerProcess` list, and seeds `view` when it is empty. */
function setOperations(
  doc: Document,
  { view, workerProcess }: Pick<ExtensionNeeds, "view" | "workerProcess">,
) {
  const operationsPath = ["operations"];
  const workerPath = ["operations", "workerProcess"];
  const viewPath = ["operations", "view"];

  if (workerProcess.length > 0 || view.length > 0) {
    ensureYamlNode(doc, operationsPath, new YAMLMap(), {
      blankLineBefore: true,
    });
  }

  if (workerProcess.length > 0) {
    const workers = ensureYamlNode(doc, workerPath, new YAMLSeq(), {
      comment:
        "These worker processes definitions are auto-generated. Do not remove or manually edit.",
    });

    workers.items = workerProcess.map((impl) =>
      doc.createNode({ type: "action", impl }),
    );
  } else if (doc.hasIn(workerPath)) {
    doc.deleteIn(workerPath);
  }

  if (view.length > 0) {
    const views = ensureYamlNode(doc, viewPath, new YAMLSeq());

    if (views.items.length === 0) {
      views.items = view.map((impl) => doc.createNode({ type: "web", impl }));
    }
  }

  const operations = doc.getIn(operationsPath);

  if (isMap(operations) && operations.items.length === 0) {
    doc.deleteIn(operationsPath);
  }
}

/**
 * The `ext.config.yaml` entry of an action lib-app owns, with the inputs and runtime the user set
 * on `existing`.
 */
function actionNode(doc: Document, action: ActionNeeds, existing?: YAMLMap) {
  const inputs = { ...getExistingInputs(existing), ...action.inputs };
  const node = new YAMLMap();

  node.set("function", action.function);
  node.set("web", action.web);
  node.set(
    "runtime",
    getExistingString("runtime", existing) ?? action.defaults.runtime,
  );

  if (Object.keys(inputs).length > 0) {
    node.set("inputs", doc.createNode(inputs));
  }

  node.set("annotations", doc.createNode(action.annotations));

  if (action.limits) {
    node.set("limits", doc.createNode(action.limits));
  }

  return node;
}

/**
 * Writes the packages lib-app owns.
 *
 * Each package's `actions` map is replaced, keeping the user's inputs and pinned runtime of each
 * action.
 */
function setPackages(
  doc: Document,
  packages: Record<string, RuntimePackageNeeds>,
) {
  if (Object.keys(packages).length === 0) {
    return;
  }

  ensureYamlNode(doc, ["runtimeManifest"], new YAMLMap(), {
    blankLineBefore: true,
  });
  ensureYamlNode(doc, ["runtimeManifest", "packages"], new YAMLMap());

  for (const [name, needs] of Object.entries(packages)) {
    const packageMap = ensureYamlNode(
      doc,
      ["runtimeManifest", "packages", name],
      new YAMLMap(),
      {
        comment:
          "This package definition is auto-generated. Do not remove or manually edit.",
      },
    );

    const existingActions = packageMap.get("actions");
    const inputs = { ...getExistingInputs(packageMap), ...needs.inputs };
    const actions = new YAMLMap();

    for (const [actionName, action] of Object.entries(needs.actions)) {
      const existing = isMap(existingActions)
        ? existingActions.get(actionName)
        : undefined;

      actions.set(
        actionName,
        actionNode(doc, action, isMap(existing) ? existing : undefined),
      );
    }

    packageMap.set("license", needs.license);

    if (Object.keys(inputs).length > 0) {
      packageMap.set("inputs", doc.createNode(inputs));
    }

    packageMap.set("actions", actions);
  }
}

/** Removes the action inputs that must no longer exist. */
function removeObsoleteInputs(doc: Document, inputs: ObsoleteInput[]) {
  for (const { action, input, value } of inputs) {
    const [packageName, actionName] = action.split("/");
    const path = [
      "runtimeManifest",
      "packages",
      packageName,
      "actions",
      actionName,
      "inputs",
      input,
    ];

    if (doc.hasIn(path) && (value === undefined || doc.getIn(path) === value)) {
      doc.deleteIn(path);
    }
  }
}

/**
 * Updates an extension point's `ext.config.yaml` with what the extension point needs, keeping
 * what the user added, and removes the obsolete hook commands.
 *
 * @param doc - The `ext.config.yaml` document.
 * @param path - The path of the file, for errors.
 * @param needs - What the extension point needs, or `undefined` when the sync doesn't update it.
 * @param obsoleteHookCommands - The commands to remove from its hooks.
 *
 * @throws A {@link CommandError} If a hook runs a script file.
 */
export function reconcileExtConfig(
  doc: Document,
  path: string,
  needs: ExtensionNeeds | undefined,
  obsoleteHookCommands: string[],
) {
  removeObsoleteHookCommands(
    doc,
    obsoleteHookCommands,
    Object.keys(needs?.hooks ?? {}),
  );

  if (!needs) {
    return;
  }

  if (needs.web !== undefined && !doc.has("web")) {
    doc.add(doc.createPair("web", needs.web));
  }

  setHooks(doc, path, needs.hooks);
  setOperations(doc, needs);
  removeObsoleteInputs(doc, needs.obsoleteInputs);
  setPackages(doc, needs.packages);
}
