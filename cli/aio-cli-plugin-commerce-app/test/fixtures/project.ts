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

import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";

import {
  withChdir,
  withTempFiles,
} from "@aio-commerce-sdk/scripting-utils/filesystem";
import { expect } from "vitest";

import { linkPackage } from "#test/fixtures/lib-app";

/** The `test/fixtures` folder. */
export const FIXTURES_DIR = new URL(".", import.meta.url).pathname;

/** The smallest app project: an empty package.json and an app config with only its metadata. */
export const APP_PROJECT = {
  "app.commerce.config.ts": [
    'import { defineConfig } from "@adobe/aio-commerce-lib-app/config";',
    "",
    "export default defineConfig({",
    "  metadata: {",
    '    description: "An app.",',
    '    displayName: "My App",',
    '    id: "my-app",',
    '    version: "1.0.0",',
    "  },",
    "});",
    "",
  ].join("\n"),
  "package.json": "{}\n",
};

/** An app config with a password field, which needs the encryption key. */
export const PASSWORD_FIELD_CONFIG = {
  "app.commerce.config.ts": [
    'import { defineConfig } from "@adobe/aio-commerce-lib-app/config";',
    "",
    "export default defineConfig({",
    "  businessConfig: {",
    "    schema: [",
    '      { default: "", label: "Secret", name: "secret", type: "password" },',
    "    ],",
    "  },",
    "  metadata: {",
    '    description: "An app.",',
    '    displayName: "My App",',
    '    id: "my-app",',
    '    version: "1.0.0",',
    "  },",
    "});",
    "",
  ].join("\n"),
};

/** The lock file of a project that npm manages. */
export const NPM_LOCK = {
  "package-lock.json": [
    "{",
    '  "lockfileVersion": 3,',
    '  "packages": {},',
    '  "requires": true',
    "}",
    "",
  ].join("\n"),
};

/** The lock file of a project that pnpm manages. */
export const PNPM_LOCK = { "pnpm-lock.yaml": "lockfileVersion: '9.0'\n" };

/** Reads every file under `dir` but `node_modules` into a record of relative paths to contents. */
export async function readFileTree(dir: string) {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  const paths = entries
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)))
    .filter((path) => !path.startsWith("node_modules"))
    .sort();

  const contents = await Promise.all(
    paths.map((path) => readFile(join(dir, path), "utf8")),
  );
  return Object.fromEntries(
    paths.map((path, index) => [path, contents[index]]),
  ) as Record<string, string>;
}

/**
 * Reads the files of the fixture folders under `test/fixtures` into one record of relative paths to
 * contents, for `withTempFiles`. A later folder wins over an earlier one.
 */
export async function fixtureFiles(...folders: string[]) {
  const trees = await Promise.all(
    folders.map((folder) => readFileTree(join(FIXTURES_DIR, folder))),
  );
  return Object.assign({}, ...trees) as Record<string, string>;
}

/**
 * Runs `callback` in a temporary app project, {@link APP_PROJECT} with `files` over it, with the
 * packed lib-app linked.
 */
export function withProject<T>(
  files: Record<string, string>,
  callback: (projectDir: string) => Promise<T>,
) {
  return withTempFiles({ ...APP_PROJECT, ...files }, async (projectDir) => {
    linkPackage(projectDir);
    return await withChdir(projectDir, () => callback(projectDir));
  });
}

/** Writes `files`, a record of relative paths to contents, into `dir`. */
export async function writeProjectFiles(
  dir: string,
  files: Record<string, string>,
) {
  await Promise.all(
    Object.entries(files).map(async ([path, content]) => {
      await mkdir(dirname(join(dir, path)), { recursive: true });
      await writeFile(join(dir, path), content);
    }),
  );
}

/** Reads a file of the project, or `undefined` when it doesn't exist. */
export function readProjectFile(
  projectDir: string,
  path: string,
): Promise<string | undefined> {
  return readFile(join(projectDir, path), "utf8").catch(() => undefined);
}

/** Reads the project's files at `paths`, `undefined` for a missing one. */
async function readProjectFiles(projectDir: string, paths: string[]) {
  const contents = await Promise.all(
    paths.map((path) => readProjectFile(projectDir, path)),
  );
  return Object.fromEntries(
    paths.map((path, index) => [path, contents[index]]),
  );
}

/** Expects each file of the project at a path of `expected` to have its content, or to be missing for `undefined`. */
export async function expectProjectFiles(
  projectDir: string,
  expected: Record<string, string | undefined>,
) {
  await expect(
    readProjectFiles(projectDir, Object.keys(expected)),
  ).resolves.toEqual(expected);
}
