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

import { parseOrThrow } from "@aio-commerce-sdk/common-utils/valibot";
import { readOptionalFile } from "@aio-commerce-sdk/scripting-utils/filesystem/helpers";
import { format, getFileInfo, resolveConfig } from "prettier";
import * as v from "valibot";
import { parse as parseYaml } from "yaml";

/** A file whose content a sync changes. `undefined` content means the file doesn't exist. */
export type FileChange = {
  after: string | undefined;
  before: string | undefined;
  path: string;
};

type Entry = FileChange & { format: boolean };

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

/**
 * The files of a project as a sync sees them: each is read from disk once and changed in memory,
 * so the changes can be written at the end or only compared.
 */
export class ProjectFiles {
  public readonly root: string;
  readonly #entries = new Map<string, Entry>();

  public constructor(root: string) {
    this.root = root;
  }

  async #entry(path: string) {
    let entry = this.#entries.get(path);

    if (!entry) {
      const content = await readOptionalFile(join(this.root, path));
      entry = { after: content, before: content, format: false, path };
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

  /** Sets the content of a file. With `format`, the file is formatted when it is written. */
  public async write(
    path: string,
    content: string,
    options?: { format?: boolean },
  ) {
    const entry = await this.#entry(path);

    entry.after = content;
    entry.format = options?.format ?? false;
  }

  public async delete(path: string) {
    const entry = await this.#entry(path);
    entry.after = undefined;
  }

  /** The files whose content differs from the disk, in the order they were first read. */
  public changes() {
    return [...this.#entries.values()]
      .filter(({ after, before }) => after !== before)
      .map(({ after, before, path }) => ({ after, before, path }));
  }

  /** Writes the changes to disk. */
  public async commit() {
    await Promise.all(
      [...this.#entries.values()].map(
        async ({ after, before, format: shouldFormat, path }) => {
          if (after === before) {
            return;
          }

          const fullPath = join(this.root, path);

          if (after === undefined) {
            await rm(fullPath, { force: true });
            return;
          }

          const content = shouldFormat
            ? await formatNewFile(fullPath, after)
            : after;

          await mkdir(dirname(fullPath), { recursive: true });
          await writeFile(fullPath, content);
        },
      ),
    );
  }
}
