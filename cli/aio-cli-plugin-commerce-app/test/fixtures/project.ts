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

import { readFile } from "node:fs/promises";
import { join } from "node:path";

import {
  withChdir,
  withTempFiles,
} from "@aio-commerce-sdk/scripting-utils/filesystem";

import { installLibApp } from "#test/fixtures/lib-app";

type LibAppOptions = Parameters<typeof installLibApp>[1];

/**
 * Runs `callback` from the root of a new app project in a temporary folder, with `files` and a fake
 * lib-app installed. The project has an empty `package.json` unless `files` has one.
 */
export function withProject<T>(
  files: Record<string, string>,
  libApp: LibAppOptions,
  callback: (projectDir: string) => Promise<T>,
) {
  return withTempFiles(
    { "app.commerce.config.ts": "", "package.json": "{}\n", ...files },
    async (projectDir) => {
      await installLibApp(projectDir, libApp);
      return await withChdir(projectDir, () => callback(projectDir));
    },
  );
}

/** Reads a file of the project, or `undefined` when it doesn't exist. */
export function readProjectFile(
  projectDir: string,
  path: string,
): Promise<string | undefined> {
  return readFile(join(projectDir, path), "utf8").catch(() => undefined);
}
