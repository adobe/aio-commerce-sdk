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

const DURATION = /^(?<amount>\d+)(?<unit>[smh])$/u;

const UNIT_MS = { h: 3_600_000, m: 60_000, s: 1000 } as const;

/**
 * Parses a duration such as `90s`, `20m` or `1h` into milliseconds.
 * @throws If the duration is not a positive whole number followed by `s`, `m` or `h`.
 */
export function parseDuration(input: string) {
  const groups = DURATION.exec(input.trim())?.groups;
  const amount = Number(groups?.amount);

  if (!(groups && amount > 0)) {
    throw new Error(
      `Expected a duration such as 90s, 20m or 1h, but got "${input}".`,
    );
  }

  // SAFETY: DURATION matches only the units of UNIT_MS.
  return amount * UNIT_MS[groups.unit as keyof typeof UNIT_MS];
}
