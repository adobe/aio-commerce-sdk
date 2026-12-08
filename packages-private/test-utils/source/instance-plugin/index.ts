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

import { dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";

/** The folder of the fake hooks. */
const HOOKS_DIR = dirname(fileURLToPath(import.meta.url));

/**
 * The `hooks` option of core's `createCommandRunner` for a plugin whose commands run the instance
 * plugin's `commerce:instance:resolve` and `commerce:instance:bind` hooks, which this repository
 * doesn't have. The fakes keep the selected instance in aio's config under `commerce.instance`
 * and take an instance only as a base URL.
 *
 * @param root - The plugin's root folder, the one the runner takes as `root`.
 * @returns Each hook's file, relative to `root`, as the runner takes it.
 */
export function instancePluginHooks(root: string | URL) {
  const from = root instanceof URL ? fileURLToPath(root) : root;
  const hook = (name: string) => relative(from, `${HOOKS_DIR}/${name}.ts`);

  return {
    "commerce:instance:bind": hook("bind"),
    "commerce:instance:resolve": hook("resolve"),
  };
}
