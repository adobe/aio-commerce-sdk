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

import { existsSync } from "node:fs";
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

import { withChdir } from "@aio-commerce-sdk/scripting-utils/filesystem";
import { readOptionalFile } from "@aio-commerce-sdk/scripting-utils/filesystem/helpers";
import { expect, inject } from "vitest";

import { LIB_APP } from "#lib/project";

/** The `test/fixtures` folder. */
export const FIXTURES_DIR = fileURLToPath(new URL(".", import.meta.url));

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

  return Object.fromEntries(
    await Promise.all(
      paths.map(
        async (path) =>
          [path, await readFile(join(dir, path), "utf8")] as const,
      ),
    ),
  );
}

/**
 * Reads the files of the fixture folders under `test/fixtures` into one record of relative paths to
 * contents. A later folder wins over an earlier one.
 */
export async function fixtureFiles(...folders: string[]) {
  const trees = await Promise.all(
    folders.map((folder) => readFileTree(join(FIXTURES_DIR, folder))),
  );
  return Object.fromEntries(trees.flatMap((tree) => Object.entries(tree)));
}

/**
 * Links a package that the global setup installed, the packed lib-app or one of its dependencies,
 * into the project's `node_modules`, unless the project has it already.
 */
export async function linkPackage(projectDir: string, name = LIB_APP) {
  const link = join(projectDir, "node_modules", name);

  if (!existsSync(link)) {
    await mkdir(dirname(link), { recursive: true });
    await symlink(join(inject("installDir"), name), link, "junction");
  }
}

/** Creates an app project of `files` in a new temporary folder, with the packed lib-app linked. */
export async function createProject(files: Record<string, string>) {
  const projectDir = await mkdtemp(join(tmpdir(), "app-"));
  await writeProjectFiles(projectDir, files);
  await linkPackage(projectDir);
  return projectDir;
}

/** Runs `callback` in a project that {@link createProject} creates of `files`, and removes it after. */
export async function withProject<T>(
  files: Record<string, string>,
  callback: (projectDir: string) => Promise<T>,
) {
  const projectDir = await createProject(files);

  try {
    return await withChdir(projectDir, () => callback(projectDir));
  } finally {
    await rm(projectDir, { force: true, recursive: true });
  }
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
export function readProjectFile(projectDir: string, path: string) {
  return readOptionalFile(join(projectDir, path));
}

/** Expects each file of the project at a path of `expected` to have its content, or to be missing for `undefined`. */
export async function expectProjectFiles(
  projectDir: string,
  expected: Record<string, string | undefined>,
) {
  const files = Object.fromEntries(
    await Promise.all(
      Object.keys(expected).map(
        async (path) =>
          [path, await readProjectFile(projectDir, path)] as const,
      ),
    ),
  );

  expect(files).toEqual(expected);
}
