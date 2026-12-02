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

import {
  existsSync,
  mkdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";

import { inject } from "vitest";

import { LIB_APP } from "#project/lib-app";

import type { ProjectDescription } from "@adobe/aio-commerce-lib-app/project";

/** A project description with nothing to do. */
export const EMPTY_DESCRIPTION: ProjectDescription = {
  actionReferences: [],
  after: { encryptionKey: false },
  extensions: [],
  files: { generated: {}, obsolete: [], scaffolds: [] },
  obsoleteHookCommands: [],
  package: {},
  typeScriptActions: false,
};

/**
 * Links a package that the global setup installed, the packed lib-app or one of its dependencies,
 * into the project's `node_modules`, synchronously as the package manager process it stands in for.
 */
export function linkPackage(projectDir: string, name = LIB_APP) {
  const link = join(projectDir, "node_modules", name);

  if (!existsSync(link)) {
    mkdirSync(dirname(link), { recursive: true });
    symlinkSync(join(inject("installDir"), name), link, "junction");
  }
}

/** Writes a package of `files`, a record of relative paths to contents, to the project's `node_modules/<name>`. */
export function installPackage(
  projectDir: string,
  name: string,
  files: Record<string, string>,
) {
  for (const [path, content] of Object.entries(files)) {
    const target = join(projectDir, "node_modules", name, path);

    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
}

const CONFIG_ENTRY = "dist/cjs/config/index.node.cjs";

/**
 * Installs lib-app 2.2.0, the last version without the `./project` entry point: its published
 * `package.json`, with the packed lib-app's `./config` standing in for its own, which has the same
 * `resolveCommerceAppConfig`.
 */
export function installLibAppWithoutProject(projectDir: string) {
  const packageJson = new URL(
    "packages/aio-commerce-lib-app-2.2.0/package.json",
    import.meta.url,
  );

  installPackage(projectDir, LIB_APP, {
    [CONFIG_ENTRY]: `module.exports = require(${JSON.stringify(join(inject("installDir"), LIB_APP, CONFIG_ENTRY))});\n`,
    "package.json": readFileSync(packageJson, "utf-8"),
  });
}
