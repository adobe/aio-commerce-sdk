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

import { cpSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import type { ProjectDescription } from "@adobe/aio-commerce-lib-app/project";

const PACKAGES_DIR = new URL("packages/", import.meta.url).pathname;

/** The app config the fake lib-app reads from any project. */
export const APP_CONFIG = {
  metadata: {
    description: "An app.",
    displayName: "My App",
    id: "my-app",
    version: "1.0.0",
  },
};

/** A description with nothing to do. */
export const EMPTY_DESCRIPTION: ProjectDescription = {
  actionReferences: [],
  after: { encryptionKey: false },
  extensions: [],
  files: { generated: {}, obsolete: [], scaffolds: [] },
  obsoleteHookCommands: [],
  package: {},
  typeScriptActions: false,
};

type FakeLibAppOptions = {
  /** The version in its `package.json`. */
  version?: string;

  /** Whether it has the `./project` entry point. */
  project?: boolean;

  /** What `describeProject` returns. */
  description?: Partial<ProjectDescription>;

  /** The message of the validation error that reading the app config throws. */
  invalidConfig?: string;

  /** What reading the app config returns, instead of {@link APP_CONFIG}. */
  config?: object;

  /** Whether the app config module has named exports. */
  hasNamedExports?: boolean;
};

/** Copies the package of `test/fixtures/packages/<name>` into the project's `node_modules/<target>`. */
export function installPackage(
  projectDir: string,
  name: string,
  target = name,
) {
  const dir = join(projectDir, "node_modules", target);
  cpSync(join(PACKAGES_DIR, name), dir, { recursive: true });
  return dir;
}

/**
 * Installs a fake `@adobe/aio-commerce-lib-app`, and the `@adobe/aio-commerce-lib-config` it
 * depends on, in the project's `node_modules`. The plugin loads both from the project, as it loads
 * whatever version the project installed. The fake reads what the test chose from its
 * `options.json`. It writes synchronously, as a package manager process that the tests replace
 * would.
 */
export function installLibApp(
  projectDir: string,
  options: FakeLibAppOptions = {},
) {
  const { project = true, version = "2.3.0" } = options;
  const libApp = installPackage(
    projectDir,
    "aio-commerce-lib-app",
    "@adobe/aio-commerce-lib-app",
  );
  installPackage(
    projectDir,
    "aio-commerce-lib-config",
    "@adobe/aio-commerce-lib-config",
  );

  const packageJsonPath = join(libApp, "package.json");
  const packageJson = JSON.parse(readFileSync(packageJsonPath, "utf8"));
  packageJson.version = version;
  if (!project) {
    packageJson.exports["./project"] = undefined;
  }
  writeFileSync(packageJsonPath, JSON.stringify(packageJson));

  writeFileSync(
    join(libApp, "options.json"),
    JSON.stringify({
      config: options.config ?? APP_CONFIG,
      description: { ...EMPTY_DESCRIPTION, ...options.description },
      hasNamedExports: options.hasNamedExports ?? false,
      invalidConfig: options.invalidConfig,
    }),
  );
}
