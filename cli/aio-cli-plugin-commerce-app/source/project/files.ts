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

import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import { format, getFileInfo, resolveConfig } from "prettier";
import { parse as parseYaml } from "yaml";

import { errorCode } from "#base/error";

/** A file whose content a sync changes. `undefined` content means the file doesn't exist. */
export type FileChange = {
  after: string | undefined;
  before: string | undefined;
  path: string;
};

type Entry = FileChange & { format: boolean };

const YAML_FILE = /\.ya?ml$/u;

/** The content of the file at `path`, or `undefined` when it doesn't exist. */
export async function readOptionalFile(path: string) {
  try {
    return await readFile(path, "utf-8");
  } catch (error) {
    if (errorCode(error) === "ENOENT") {
      return;
    }

    throw error;
  }
}

/** Formats a file the plugin creates with prettier and the project's prettier config, when prettier knows its language. */
export async function formatNewFile(path: string, content: string) {
  const { inferredParser } = await getFileInfo(path);

  if (!inferredParser) {
    return content;
  }

  const options = (await resolveConfig(path)) ?? {};

  return await format(content, { ...options, filepath: path });
}

function parseValue(path: string, content: string) {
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
    return parseValue(path, before) !== parseValue(path, after);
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
    return [...this.#entries.values()].flatMap(({ after, before, path }) =>
      after === before ? [] : [{ after, before, path } satisfies FileChange],
    );
  }

  /** Writes the changes to disk. */
  public async commit() {
    await Promise.all(
      this.changes().map(async ({ after, path }) => {
        const fullPath = join(this.root, path);

        if (after === undefined) {
          await rm(fullPath, { force: true });

          return;
        }

        const content =
          this.#entries.get(path)?.format === true
            ? await formatNewFile(fullPath, after)
            : after;

        await mkdir(dirname(fullPath), { recursive: true });

        await writeFile(fullPath, content);
      }),
    );
  }
}
