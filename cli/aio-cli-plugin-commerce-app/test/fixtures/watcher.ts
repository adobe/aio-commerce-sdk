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

import { parseOrThrow } from "@aio-commerce-sdk/runtime-utils/valibot";
import * as v from "valibot";
import { vi } from "vitest";

import { FIXTURES_DIR } from "#test/fixtures/project";

const RECORD_LAUNCH = join(FIXTURES_DIR, "watcher/record-launch.mjs");

const WatcherLaunchSchema = v.object({
  args: v.array(v.string()),
  env: v.record(v.string(), v.string()),
  pid: v.number(),
});

type WatcherLaunch = v.InferOutput<typeof WatcherLaunchSchema>;

/** Whether the process with `pid` is still running. */
export function isProcessRunning(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return !(
      error instanceof Error &&
      "code" in error &&
      error.code === "ESRCH"
    );
  }
}

async function readLaunch(record: string) {
  try {
    return parseOrThrow(
      WatcherLaunchSchema,
      JSON.parse(await readFile(record, "utf8")),
    );
  } catch {
    return null;
  }
}

function stopProcess(pid: number) {
  if (!isProcessRunning(pid)) {
    return;
  }

  try {
    process.kill(pid, "SIGTERM");
  } catch (error) {
    if (
      !(error instanceof Error && "code" in error && error.code === "ESRCH")
    ) {
      throw error;
    }
  }
}

/**
 * Runs `callback` with the stand-in watcher script installed in `process.argv[1]` and `CI`
 * cleared, restoring `process.argv[1]` and stopping any watcher left running on exit.
 *
 * @param dir - Folder where the stand-in writes its launch record.
 * @param callback - Receives `waitForLaunch`, which resolves once the watcher has started.
 */
export async function withWatcher<T>(
  dir: string,
  callback: (watcher: {
    waitForLaunch: () => Promise<WatcherLaunch>;
  }) => Promise<T>,
) {
  const record = join(dir, "watcher-launch.json");
  vi.stubEnv("CI", undefined);
  vi.stubEnv("WATCHER_RECORD", record);

  let launch: WatcherLaunch | undefined;
  const waitForLaunch = async () => {
    if (launch) {
      return launch;
    }

    launch = await vi.waitFor(
      async () => {
        const content = await readFile(record, "utf8");
        return parseOrThrow(WatcherLaunchSchema, JSON.parse(content));
      },
      { timeout: 5000 },
    );

    return launch;
  };

  // The plugin starts the watcher with its own binary, which it reads from `process.argv`.
  const [, binary] = process.argv;
  process.argv[1] = RECORD_LAUNCH;

  try {
    return await callback({ waitForLaunch });
  } finally {
    process.argv[1] = binary;
    launch ??= (await readLaunch(record)) ?? undefined;

    if (launch) {
      stopProcess(launch.pid);
    }
  }
}
