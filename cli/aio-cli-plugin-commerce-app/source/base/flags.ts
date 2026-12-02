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

import { Flags } from "@oclif/core";

const DEFAULT_TIMEOUT_MS = 5 * 60 * 1000;

const DURATION = /^(?<amount>\d+)(?<unit>[smh])$/u;

const UNIT_MS = new Map([
  ["h", 3_600_000],
  ["m", 60_000],
  ["s", 1000],
]);

/**
 * Parses a duration such as `90s`, `20m` or `1h` into milliseconds.
 * @throws If the duration is not a positive whole number followed by `s`, `m` or `h`.
 */
function parseDuration(input: string) {
  const groups = DURATION.exec(input.trim())?.groups;
  const amount = Number(groups?.amount);
  const unitMs = groups && UNIT_MS.get(groups.unit);

  if (!(unitMs && amount > 0)) {
    throw new Error(
      `Expected a duration such as 90s, 20m or 1h, but got "${input}".`,
    );
  }

  return amount * unitMs;
}

/** `--instance` of the commands that act on the workspace's associated instance. */
export const associatedInstanceFlag = Flags.string({
  description:
    "Base URL of the Commerce instance. It must be the instance the workspace is associated with.",
  helpValue: "<base-url>",
});

/** `--dry-run` of the commands that change remote state. */
export const dryRunFlag = Flags.boolean({
  description:
    "Run every read and check, and show what would change, without changing it.",
});

const EXTENSION_DESCRIPTION =
  "The extension point to update, such as commerce/extensibility/1, besides the files every extension point shares. Defaults to every extension point.";

/** `--extension` of `sync`, which updates one extension point as a hook does. */
export const extensionFlag = Flags.string({
  description: EXTENSION_DESCRIPTION,
  helpValue: "<id>",
});

/** `--extension` of the hook commands, which App Builder runs for one extension point. */
export const hookExtensionFlag = Flags.string({
  description: EXTENSION_DESCRIPTION,
  env: "EXTENSION",
  helpValue: "<id>",
});

/** `--follow` and `--timeout` of the commands that start or read a run. */
export const followFlags = {
  follow: Flags.boolean({
    description: "Follow the run until it succeeds or fails.",
  }),
  timeout: Flags.custom<number>({
    default: DEFAULT_TIMEOUT_MS,
    defaultHelp: async () => "5m",
    description:
      "How long to follow the run before exiting with 4, such as 90s, 20m or 1h. The run keeps going.",
    helpValue: "<duration>",
    parse: async (input) => parseDuration(input),
  })(),
};
