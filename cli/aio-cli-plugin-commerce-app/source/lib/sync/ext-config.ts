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

import { ensureYamlNode } from "@adobe/aio-cli-lib-commerce/project";
import { isMap, isScalar, YAMLMap, YAMLSeq } from "yaml";

import type {
  ActionNeeds,
  ExtensionNeeds,
  RuntimePackageNeeds,
} from "@adobe/aio-commerce-lib-app/project";
import type { Document, Pair } from "yaml";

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

/**
 * Updates an extension point's `ext.config.yaml` with what the extension point needs, keeping
 * what the user added.
 *
 * @param doc - The `ext.config.yaml` document.
 * @param needs - What the extension point needs.
 */
export function reconcileExtConfig(doc: Document, needs: ExtensionNeeds) {
  if (needs.web !== undefined && !doc.has("web")) {
    doc.add(doc.createPair("web", needs.web));
  }

  setOperations(doc, needs);
  setPackages(doc, needs.packages);
}
