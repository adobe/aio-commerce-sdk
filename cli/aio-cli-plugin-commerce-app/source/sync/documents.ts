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
import { isPlainObject } from "es-toolkit";
import { isScalar, parseDocument, YAMLMap } from "yaml";

import { CommandError } from "#base/error";

import type { Document, Pair, ToStringOptions } from "yaml";
import type { ProjectFiles } from "#project/files";

const INDENT = /^(?<indent>[ \t]+)"/mu;
const DEFAULT_INDENT = 2;

/** The key of a YAML map entry, as a string. */
export function pairKey(pair: Pair) {
  return String(isScalar(pair.key) ? pair.key.value : pair.key);
}

/** The error of a project file that can't be read. */
export function invalidFile(path: string, reason: string, cause?: unknown) {
  return new CommandError(
    {
      code: "invalid-project-file",
      hint: `Fix ${path}, then run the command again.`,
      message: `${path} can't be read: ${reason}`,
    },
    { cause },
  );
}

/**
 * Edits a YAML file with the `yaml` Document API, which keeps its comments and order. The file is
 * written only when its value changed, and created when it doesn't exist.
 *
 * @param files - The project's files.
 * @param path - The path of the file, relative to the project root.
 * @param edit - Edits the document in place.
 * @param options - How to write the document.
 * @returns What `edit` returns.
 * @throws A {@link CommandError} If the file isn't valid YAML.
 */
export async function editYaml<T>(
  files: ProjectFiles,
  path: string,
  edit: (doc: Document) => T,
  options?: ToStringOptions,
) {
  const content = await files.read(path);
  const doc: Document = parseDocument(content ?? "", {
    keepSourceTokens: true,
  });

  if (doc.errors.length > 0) {
    throw invalidFile(path, doc.errors[0].message, doc.errors[0]);
  }

  doc.contents ??= new YAMLMap();
  const before = JSON.stringify(doc.toJS());
  const result = edit(doc);

  if (JSON.stringify(doc.toJS()) !== before) {
    await files.write(path, doc.toString(options));
  }

  return result;
}

/**
 * Edits a JSON object file and keeps its indentation. The file is written only when its value
 * changed, and created when it doesn't exist.
 *
 * @param files - The project's files.
 * @param path - The path of the file, relative to the project root.
 * @param edit - Edits the object in place.
 * @throws A {@link CommandError} If the file isn't a JSON object.
 */
export async function editJson(
  files: ProjectFiles,
  path: string,
  edit: (value: Record<string, unknown>) => void,
) {
  const content = await files.read(path);

  let value: unknown;
  try {
    value = content === undefined ? {} : JSON.parse(content);
  } catch (error) {
    throw invalidFile(path, stringifyError(error), error);
  }

  if (!isPlainObject(value)) {
    throw invalidFile(path, "it is not a JSON object.");
  }

  const before = JSON.stringify(value);
  edit(value);

  if (JSON.stringify(value) === before) {
    return;
  }

  const indent = content?.match(INDENT)?.groups?.indent ?? DEFAULT_INDENT;
  await files.write(path, `${JSON.stringify(value, null, indent)}\n`);
}
