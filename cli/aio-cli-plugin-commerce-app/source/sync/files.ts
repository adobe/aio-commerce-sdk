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

import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import { stringifyError } from "@adobe/aio-commerce-lib-core/error";
import { readOptionalFile } from "@aio-commerce-sdk/scripting-utils/filesystem/helpers";
import { isPlainObject } from "es-toolkit";
import { isScalar, parseDocument, YAMLMap } from "yaml";

import { CommandError } from "#base/error";
import { formatNewFile } from "#project/files";

import type { Document, Pair, ToStringOptions } from "yaml";

/** A file whose content a sync changes. `undefined` content means the file doesn't exist. */
export type FileChange = {
  after: string | undefined;
  before: string | undefined;
  path: string;
};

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
 * Writes changes to the project at `root`: creates the folders and files, writes over them, and
 * deletes the files whose content is `undefined`.
 */
export async function writeChanges(root: string, changes: FileChange[]) {
  await Promise.all(
    changes.map(async ({ after, path }) => {
      const fullPath = join(root, path);

      if (after === undefined) {
        await rm(fullPath, { force: true });
        return;
      }

      await mkdir(dirname(fullPath), { recursive: true });
      await writeFile(fullPath, after);
    }),
  );
}

/**
 * The files of a project as a sync sees them: each is read from disk once and changed in memory,
 * so the changes can be written at the end or only compared.
 */
export class ProjectFiles {
  public readonly root: string;
  readonly #entries = new Map<string, FileChange>();

  public constructor(root: string) {
    this.root = root;
  }

  async #entry(path: string) {
    let entry = this.#entries.get(path);

    if (!entry) {
      const content = await readOptionalFile(join(this.root, path));
      entry = { after: content, before: content, path };
      this.#entries.set(path, entry);
    }

    return entry;
  }

  /** The content of a file, relative to the root, or `undefined` when it doesn't exist. */
  public async read(path: string) {
    const entry = await this.#entry(path);
    return entry.after;
  }

  public async exists(path: string) {
    return (await this.read(path)) !== undefined;
  }

  /** Sets the content of a file. With `format`, the content is formatted with the project's prettier config. */
  public async write(
    path: string,
    content: string,
    options?: { format?: boolean },
  ) {
    const entry = await this.#entry(path);

    entry.after =
      options?.format === true
        ? await formatNewFile(join(this.root, path), content)
        : content;
  }

  public async delete(path: string) {
    const entry = await this.#entry(path);
    entry.after = undefined;
  }

  /**
   * Edits a YAML file with the `yaml` Document API, which keeps its comments and order. The file
   * is written only when its value changed, and created when it doesn't exist.
   *
   * @param path - The path of the file, relative to the project root.
   * @param edit - Edits the document in place.
   * @param options - How to write the document.
   * @returns What `edit` returns.
   * @throws A {@link CommandError} If the file isn't valid YAML.
   */
  public async editYaml<T>(
    path: string,
    edit: (doc: Document) => T,
    options?: ToStringOptions,
  ) {
    const content = await this.read(path);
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
      await this.write(path, doc.toString(options));
    }

    return result;
  }

  /**
   * Edits a JSON object file and keeps its indentation. The file is written only when its value
   * changed, and created when it doesn't exist.
   *
   * @param path - The path of the file, relative to the project root.
   * @param edit - Edits the object in place.
   * @throws A {@link CommandError} If the file isn't a JSON object.
   */
  public async editJson(
    path: string,
    edit: (value: Record<string, unknown>) => void,
  ) {
    const content = await this.read(path);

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
    await this.write(path, `${JSON.stringify(value, null, indent)}\n`);
  }

  /** The files whose content differs from the disk, in the order they were first read. */
  public changes() {
    return [...this.#entries.values()]
      .filter(({ after, before }) => after !== before)
      .map(({ after, before, path }) => ({ after, before, path }));
  }
}
