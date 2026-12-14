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

import { parse } from "yaml";

export type Catalogs = Record<string, Record<string, string>>;

/** Returns the named catalogs, with the default catalog under `default`. */
export async function readCatalogs(workspaceRoot: string): Promise<Catalogs> {
  const { catalog = {}, catalogs = {} } =
    parse(
      await readFile(join(workspaceRoot, "pnpm-workspace.yaml"), "utf-8"),
    ) ?? {};

  return { default: catalog, ...catalogs };
}
