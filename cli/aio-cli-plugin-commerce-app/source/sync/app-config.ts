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

import { posix } from "node:path";

import {
  getOrCreateMap,
  getOrCreateSeq,
} from "@aio-commerce-sdk/scripting-utils/yaml/helpers";
import { isMap, isNode } from "yaml";

import { CommandError } from "#base/error";
import { pairKey } from "#sync/documents";
import { removeObsoleteHookCommands } from "#sync/ext-config";

import type { ExtensionNeeds } from "@adobe/aio-commerce-lib-app/project";
import type { Document, Pair, YAMLMap } from "yaml";

/** The path of App Builder's app config, relative to the project root. */
export const APP_CONFIG_PATH = "app.config.yaml";

/** The path of the file that lists the extension points to install, relative to the project root. */
export const INSTALL_YAML_PATH = "install.yaml";

/**
 * Sorts the extension points in the order of `ids`, after which come the others in their own order.
 *
 * @returns Whether it changed the order.
 */
function sortExtensions(extensions: YAMLMap, ids: string[]) {
  const rank = (pair: Pair) => {
    const index = ids.indexOf(pairKey(pair));
    return index === -1 ? ids.length : index;
  };

  const pairs = extensions.items;
  const ranks = pairs.map(rank);

  if (ranks.every((value, index) => index === 0 || ranks[index - 1] <= value)) {
    return false;
  }

  const [first, second] = pairs;

  // The yaml library keeps the comment above the first entry on the map, so it would stay at the top instead of moving with its entry.
  if (extensions.commentBefore && isNode(first.key)) {
    first.key.commentBefore = extensions.commentBefore;
    extensions.commentBefore = undefined;
  }

  pairs.sort((left, right) => rank(left) - rank(right));

  // The first entry has no blank line above it. An entry that moves down from the top takes the spacing its neighbours use.
  if (isNode(first.key) && pairs[0] !== first) {
    first.key.spaceBefore =
      isNode(second?.key) && Boolean(second.key.spaceBefore);
  }

  if (isNode(pairs[0].key)) {
    pairs[0].key.spaceBefore = false;
  }

  return true;
}

/** The `$include` path of each extension point in `app.config.yaml`. */
function extensionIncludes(doc: Document) {
  const extensions = doc.get("extensions");

  if (!isMap(extensions)) {
    return [];
  }

  return extensions.items.map((pair) => {
    const include = isMap(pair.value) ? pair.value.get("$include") : undefined;

    return {
      id: pairKey(pair),
      include:
        typeof include === "string" ? posix.normalize(include) : undefined,
    };
  });
}

function assertIncludeEntry(
  entry: unknown,
  extensionPointId: string,
  extConfigPath: string,
) {
  const include = isMap(entry) ? entry.get("$include") : undefined;
  const isInclude =
    isMap(entry) &&
    entry.items.length === 1 &&
    typeof include === "string" &&
    posix.normalize(include) === extConfigPath;

  if (!isInclude) {
    throw new CommandError({
      code: "invalid-extension-point-entry",
      hint: `Move its settings to ${extConfigPath} and leave only \`$include: ${extConfigPath}\` for it in ${APP_CONFIG_PATH}.`,
      message: `${APP_CONFIG_PATH} must include ${extConfigPath} for ${extensionPointId}, and nothing else.`,
    });
  }
}

/**
 * Includes each extension point's `ext.config.yaml` in `app.config.yaml`, in the required order,
 * and removes obsolete commands from the hooks declared inline.
 *
 * @returns The ids of the extension points it added, whether it changed their order, and the
 * `$include` path of each extension point.
 * @throws A {@link CommandError} If a needed extension point has an entry other than `$include` of its `ext.config.yaml`.
 */
export function reconcileAppConfig(
  doc: Document,
  extensions: ExtensionNeeds[],
  obsoleteHookCommands: string[],
) {
  if (extensions.length === 0 && !doc.has("extensions")) {
    return { added: [], includes: [], reordered: false };
  }

  const map = getOrCreateMap(doc, ["extensions"]);
  const added: string[] = [];

  for (const { extConfigPath, extensionPointId } of extensions) {
    const path = ["extensions", extensionPointId];

    if (doc.hasIn(path)) {
      assertIncludeEntry(doc.getIn(path), extensionPointId, extConfigPath);
      continue;
    }

    added.push(extensionPointId);
    const entry = getOrCreateMap(doc, path, {
      onBeforeCreate: (pair) => {
        pair.key.spaceBefore = map.items.length > 0;
      },
    });

    entry.set("$include", extConfigPath);
  }

  const reordered = sortExtensions(
    map,
    extensions.map(({ extensionPointId }) => extensionPointId),
  );

  for (const pair of map.items) {
    if (isMap(pair.value)) {
      removeObsoleteHookCommands(pair.value, obsoleteHookCommands);
    }
  }

  return { added, includes: extensionIncludes(doc), reordered };
}

/** Lists each extension point in `install.yaml`. */
export function reconcileInstallYaml(
  doc: Document,
  extensions: ExtensionNeeds[],
) {
  if (extensions.length === 0) {
    return;
  }

  const list = getOrCreateSeq(doc, ["extensions"]);

  for (const { extensionPointId } of extensions) {
    const listed = list.items.some(
      (item) =>
        isMap(item) && item.get("extensionPointId") === extensionPointId,
    );

    if (!listed) {
      const node = doc.createNode({ extensionPointId });
      node.spaceBefore = list.items.length > 0;
      list.items.push(node);
    }
  }
}
