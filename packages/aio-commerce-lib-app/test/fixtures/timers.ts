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

import { vi } from "vitest";

/** How far the fake clock moves after each turn of the event loop. */
const STEP_MS = 100;

/**
 * Runs the call on a fake clock that moves forward until the call settles, so the waits between two
 * syncs of a run pass at once. The clock moves in small steps, so a request gets its answer long
 * before its timeout.
 */
export async function withFakeClock<T>(call: () => Promise<T>): Promise<T> {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  try {
    let settled = false;
    const result = call();
    result.then(
      () => {
        settled = true;
      },
      () => {
        settled = true;
      },
    );

    while (!settled) {
      // biome-ignore lint/performance/noAwaitInLoops: Each step waits for a turn of the event loop.
      await vi.advanceTimersByTimeAsync(STEP_MS);
    }

    return await result;
  } finally {
    vi.useRealTimers();
  }
}
