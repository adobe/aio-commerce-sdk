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

import { describe, expect, test } from "vitest";

import ConfigOpen from "#commands/app/config/open/index";
import { runCommand } from "#test/fixtures/run-command";
import {
  setupBusinessConfigTest,
  WEBSITE_ID,
} from "#test/setup/business-config";
import { serveAssociation } from "#test/setup/cams";

setupBusinessConfigTest();

describe("aio commerce app config open", () => {
  test("prints the configuration page of the project's app on its associated instance", async () => {
    serveAssociation();

    const { exitCode, stdout } = await runCommand(ConfigOpen);

    expect(exitCode).toBe(0);
    expect(stdout).toBe(
      "https://experience.adobe.com/#/@org-1%40AdobeOrg/commerce/app-management/aHR0cHM6Ly9jb21tZXJjZS5leGFtcGxlLmNvbS9lbnYvcGFhcw==/configure/ext-1\n",
    );
  });

  test("opens the page at the scope --scope names", async () => {
    serveAssociation();

    const { exitCode, stdout } = await runCommand(ConfigOpen, [
      "--scope",
      "website:base",
    ]);

    expect(exitCode).toBe(0);
    expect(stdout).toBe(
      `https://experience.adobe.com/#/@org-1%40AdobeOrg/commerce/app-management/aHR0cHM6Ly9jb21tZXJjZS5leGFtcGxlLmNvbS9lbnYvcGFhcw==/configure/ext-1?scope=${WEBSITE_ID}\n`,
    );
  });
});
