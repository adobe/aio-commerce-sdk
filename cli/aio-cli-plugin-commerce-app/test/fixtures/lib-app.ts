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

import { cpSync, existsSync, mkdirSync, symlinkSync } from "node:fs";
import { dirname, join } from "node:path";

import { inject } from "vitest";

import { LIB_APP } from "#project/lib-app";

import type { ProjectDescription } from "@adobe/aio-commerce-lib-app/project";

const PACKAGES_DIR = new URL("packages/", import.meta.url).pathname;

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

/** Copies the package of `test/fixtures/packages/<name>` into the project's `node_modules/<target>`. */
export function installPackage(
  projectDir: string,
  name: string,
  target = name,
) {
  cpSync(join(PACKAGES_DIR, name), join(projectDir, "node_modules", target), {
    recursive: true,
  });
}
