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

import { join } from "node:path";

import { parseOrThrow } from "@aio-commerce-sdk/common-utils/valibot";
import { readOptionalFile } from "@aio-commerce-sdk/scripting-utils/filesystem/helpers";
import { format, getFileInfo, resolveConfig } from "prettier";
import * as v from "valibot";
import { parse as parseYaml } from "yaml";

import type { FileChange } from "#sync/files";

const YAML_FILE = /\.ya?ml$/u;
const DependenciesSchema = v.optional(v.record(v.string(), v.string()), {});

/** The fields of a `package.json` that the plugin reads. */
const PackageJsonSchema = v.object({
  dependencies: DependenciesSchema,
  devDependencies: DependenciesSchema,
  type: v.optional(v.string()),
});

/**
 * Reads the `package.json` of the folder.
 *
 * @returns The fields the plugin reads, or `undefined` when the folder has no `package.json`.
 * @throws If the file isn't JSON, or a field the plugin reads has the wrong type.
 */
export async function readPackageJson(dir: string) {
  const path = join(dir, "package.json");
  const content = await readOptionalFile(path);
  return content === undefined
    ? undefined
    : parseOrThrow(
        PackageJsonSchema,
        JSON.parse(content),
        `${path} is invalid.`,
      );
}

/** Formats a file the plugin creates with prettier and the project's prettier config, when prettier knows its language. */
export async function formatNewFile(path: string, content: string) {
  const { inferredParser } = await getFileInfo(path);

  if (!inferredParser) {
    return content;
  }

  return await format(content, {
    ...(await resolveConfig(path)),
    filepath: path,
  });
}

/** What a file's content means: its parsed value for JSON and YAML, its text for anything else. */
function meaning(path: string, content: string) {
  if (path.endsWith(".json")) {
    return JSON.stringify(JSON.parse(content));
  }

  return YAML_FILE.test(path) ? JSON.stringify(parseYaml(content)) : content;
}

/** Whether a change alters the file's meaning: its parsed value for JSON and YAML, its text for anything else. */
export function changesMeaning({ after, before, path }: FileChange) {
  if (before === undefined || after === undefined) {
    return before !== after;
  }

  try {
    return meaning(path, before) !== meaning(path, after);
  } catch {
    return before !== after;
  }
}
