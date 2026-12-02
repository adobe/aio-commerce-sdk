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

import { join } from "node:path";

import { inject } from "vitest";

import { LIB_APP } from "#project/lib-app";
import { writeProjectFiles } from "#test/fixtures/project";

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
 * Installs lib-app 2.2.0, the last version without the `./project` entry point, into the project's
 * `node_modules`. Its `./config` is the packed lib-app's.
 */
export async function installLibAppWithoutProject(projectDir: string) {
  const config = join(
    inject("installDir"),
    LIB_APP,
    "dist/cjs/config/index.node.cjs",
  );

  await writeProjectFiles(join(projectDir, "node_modules", LIB_APP), {
    "config.cjs": `module.exports = require(${JSON.stringify(config)});\n`,
    "package.json": [
      "{",
      '  "name": "@adobe/aio-commerce-lib-app",',
      '  "version": "2.2.0",',
      '  "exports": {',
      '    "./config": "./config.cjs",',
      '    "./package.json": "./package.json"',
      "  }",
      "}",
      "",
    ].join("\n"),
  });
}
