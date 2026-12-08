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

import { readdir } from "node:fs/promises";
import { basename, dirname, join, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { COMMAND_FOLDERS } from "../source/lib/command-folders";

/** Every command's id and source file, from each folder of commands. */
const sources = await Promise.all(
  Object.entries(COMMAND_FOLDERS).map(async ([folder, topic]) => {
    const dir = fileURLToPath(new URL(`../source/${folder}`, import.meta.url));
    const files = await readdir(dir, { recursive: true });
    return files
      .filter((file) => basename(file) === "index.ts")
      .map((file) => ({
        id: [...topic, ...dirname(file).split(sep)].join(":"),
        path: join(dir, file),
      }));
  }),
);

/** The plugin's commands by id, loaded from their source, for the development entry. */
export default Object.fromEntries(
  await Promise.all(
    sources
      .flat()
      .map(async ({ id, path }) => [id, (await import(path)).default]),
  ),
);
