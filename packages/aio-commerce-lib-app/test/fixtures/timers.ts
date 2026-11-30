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

/** The time the CAMS client waits between two syncs of a run. */
const POLL_INTERVAL_MS = 2000;

/**
 * Makes the waits between two syncs of a run end at once. Other timers, such as request timeouts,
 * keep their delay.
 *
 * @param onWait - Called at the start of each wait.
 * @returns The spy on `setTimeout`, whose `waits` counts the waits.
 */
export function skipPollWaits(onWait?: () => void) {
  type Handler = (...args: unknown[]) => void;
  const realSetTimeout = globalThis.setTimeout as (
    handler: Handler,
    delay?: number,
    ...args: unknown[]
  ) => ReturnType<typeof setTimeout>;

  const spy = vi.spyOn(globalThis, "setTimeout").mockImplementation(((
    handler: Handler,
    delay?: number,
    ...args: unknown[]
  ) => {
    if (delay !== POLL_INTERVAL_MS) {
      return realSetTimeout(handler, delay, ...args);
    }

    onWait?.();
    return realSetTimeout(handler, 0, ...args);
  }) as typeof setTimeout);

  return {
    restore: () => spy.mockRestore(),
    waits: () =>
      spy.mock.calls.filter(([, delay]) => delay === POLL_INTERVAL_MS).length,
  };
}
