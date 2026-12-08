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

import { createCommandRunner } from "@adobe/aio-cli-lib-commerce/testing";
import { settings } from "@oclif/core";
import { vi } from "vitest";

// oclif doesn't expand the `${configDir}` paths of the SDK's tsconfig, so it warns that it can't
// find the hook files' source. Node loads them as they are.
settings.enableAutoTranspile = false;

/** Runs a command of the plugin with the instance plugin's hooks, as when the facade is installed. */
export const runCommand = createCommandRunner({
  root: new URL("../..", import.meta.url),
  hooks: {
    "commerce:instance:bind": "./test/fixtures/instance-plugin/bind.ts",
    "commerce:instance:resolve": "./test/fixtures/instance-plugin/resolve.ts",
  },
});

/** Runs a command as {@link runCommand} does, with `--json`, and parses the document it printed. */
export async function runJson(
  ...[command, argv = [], options]: Parameters<typeof runCommand>
) {
  const run = await runCommand(command, ["--json", ...argv], options);
  return { ...run, json: JSON.parse(run.stdout) };
}

/**
 * Advances the fake clock in small steps until `promise` settles, so the command reaches each of
 * its waits.
 */
export async function settle<T>(promise: Promise<T>) {
  let settled = false;
  const result = promise.finally(() => {
    settled = true;
  });

  while (!settled) {
    // biome-ignore lint/performance/noAwaitInLoops: Each step lets the command reach its next wait.
    await vi.advanceTimersByTimeAsync(100);
  }

  return await result;
}
