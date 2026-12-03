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
import { parseOrThrow } from "@aio-commerce-sdk/common-utils/valibot";
import { readOptionalFile } from "@aio-commerce-sdk/scripting-utils/filesystem/helpers";
import { isPlainObject } from "es-toolkit";
import { format, getFileInfo, resolveConfig } from "prettier";
import * as v from "valibot";
import { parseDocument, YAMLMap } from "yaml";

import { CommandError } from "#lib/errors";

import type { CommerceSdkValidationError } from "@adobe/aio-commerce-lib-core/error";
import type { Document, ToStringOptions } from "yaml";

const PackagesSchema = v.optional(v.record(v.string(), v.string()));

/** The fields of a `package.json` that the plugin reads or changes, with the others as they are. */
export const PackageJsonSchema = v.looseObject({
  dependencies: PackagesSchema,
  devDependencies: PackagesSchema,
  imports: v.optional(v.record(v.string(), v.unknown())),
  scripts: v.optional(v.record(v.string(), v.string())),
  type: v.optional(v.string()),
});

/** A `package.json`, with the fields the plugin reads or changes typed. */
export type PackageJson = v.InferOutput<typeof PackageJsonSchema>;

/** The fields of a `package.json` that the commands read without changing it. */
const ReadPackageJsonSchema = v.pick(PackageJsonSchema, [
  "dependencies",
  "devDependencies",
  "type",
]);

/**
 * Reads the `package.json` of the project at `root`.
 *
 * @param root - The project root.
 * @returns Its content, or `undefined` when the project has no `package.json`.
 * @throws A {@link SyntaxError} If the file isn't JSON.
 * @throws A {@link CommerceSdkValidationError} If a field the plugin reads has the wrong type.
 */
export async function readProjectPackageJson(root: string) {
  const path = join(root, "package.json");
  const content = await readOptionalFile(path);
  return content === undefined
    ? undefined
    : parseOrThrow(
        ReadPackageJsonSchema,
        JSON.parse(content),
        `${path} is invalid.`,
      );
}

/** The path of App Builder's app config, relative to the project root. */
export const APP_CONFIG_PATH = "app.config.yaml";

/** A file whose content a sync changes. `undefined` content means the file doesn't exist. */
export type FileChange = {
  after: string | undefined;
  before: string | undefined;
  path: string;
};

/** The indentation of the first indented key of a JSON file. */
const INDENT = /^(?<indent>[ \t]+)"/mu;
const DEFAULT_INDENT = 2;

/**
 * Creates the error of a project file that can't be read.
 *
 * @param path - The file, relative to the project root.
 * @param reason - Why it can't be read.
 * @param cause - The error that kept it from being read.
 */
export function createInvalidFileError(
  path: string,
  reason: string,
  cause?: unknown,
) {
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
 * Formats a file the plugin creates with prettier and the project's prettier config, when prettier
 * knows its language.
 *
 * @param path - The file's path, which picks the language and the config.
 * @param content - The file's content.
 */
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

/**
 * Writes changes to the project at `root`: creates the folders and files, writes over them, and
 * deletes the files whose content is `undefined`.
 *
 * @param root - The project root.
 * @param changes - The files to write or delete.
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
  /** The project root. */
  public readonly root: string;
  /** Each file read so far, by path. */
  readonly #entries = new Map<string, FileChange>();

  public constructor(root: string) {
    this.root = root;
  }

  /** The entry of a file, read from disk the first time. */
  async #entry(path: string) {
    let entry = this.#entries.get(path);

    if (!entry) {
      const content = await readOptionalFile(join(this.root, path));
      entry = { after: content, before: content, path };
      this.#entries.set(path, entry);
    }

    return entry;
  }

  /**
   * Reads a file, or `undefined` when it doesn't exist.
   *
   * @param path - The file, relative to the root.
   */
  public async read(path: string) {
    const entry = await this.#entry(path);
    return entry.after;
  }

  /**
   * Whether a file exists.
   *
   * @param path - The file, relative to the root.
   */
  public async exists(path: string) {
    return (await this.read(path)) !== undefined;
  }

  /**
   * Sets the content of a file.
   *
   * @param path - The file, relative to the root.
   * @param content - Its new content.
   */
  public async write(path: string, content: string) {
    const entry = await this.#entry(path);
    entry.after = content;
  }

  /**
   * Sets the content of a file, formatted with {@link formatNewFile}.
   *
   * @param path - The file, relative to the root.
   * @param content - Its new content.
   */
  public async writeFormatted(path: string, content: string) {
    await this.write(path, await formatNewFile(join(this.root, path), content));
  }

  /**
   * Marks a file for removal.
   *
   * @param path - The file, relative to the root.
   */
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
      throw createInvalidFileError(path, doc.errors[0].message, doc.errors[0]);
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
   * Edits the project's `package.json`, keeping the order of its fields and its indentation. The
   * file is written only when its value changed, and created when it doesn't exist.
   *
   * @param edit - Edits the fields in place.
   * @throws A {@link CommandError} If the file isn't a JSON object, or a field the plugin reads has
   * the wrong type.
   */
  public async editPackageJson(edit: (pkg: PackageJson) => void) {
    const content = await this.read("package.json");

    let value: unknown;
    try {
      value = content === undefined ? {} : JSON.parse(content);
    } catch (error) {
      throw createInvalidFileError(
        "package.json",
        stringifyError(error),
        error,
      );
    }

    if (!isPlainObject(value)) {
      throw createInvalidFileError("package.json", "it is not a JSON object.");
    }

    let pkg: PackageJson;
    try {
      pkg = parseOrThrow(
        PackageJsonSchema,
        value,
        "A field has the wrong type.",
      );
    } catch (error) {
      throw createInvalidFileError(
        "package.json",
        stringifyError(error),
        error,
      );
    }

    const before = JSON.stringify(value);
    edit(pkg);
    // valibot's output puts the schema's fields first, so the edits go back into the parsed object.
    Object.assign(value, pkg);

    if (JSON.stringify(value) === before) {
      return;
    }

    const indent = content?.match(INDENT)?.groups?.indent ?? DEFAULT_INDENT;
    await this.write(
      "package.json",
      `${JSON.stringify(value, null, indent)}\n`,
    );
  }

  /** The files whose content differs from the disk, in the order they were first read. */
  public changes() {
    return [...this.#entries.values()].filter(
      ({ after, before }) => after !== before,
    );
  }
}
