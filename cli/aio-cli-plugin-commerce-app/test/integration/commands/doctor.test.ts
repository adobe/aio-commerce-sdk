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

import { HttpResponse } from "msw";
import { beforeEach, describe, expect, test } from "vitest";

import Doctor from "#commands/commerce/app/doctor";
import Sync from "#commands/commerce/app/sync";
import {
  extension,
  projectDir,
  serve,
  serveAssociation,
  serveNoAssociation,
  setupCamsTest,
  stubAioConfigEnv,
} from "#test/fixtures/cams";
import { linkPackage } from "#test/fixtures/lib-app";
import { useFakePackageManager } from "#test/fixtures/package-manager";
import { runCommand } from "#test/fixtures/run-command";

useFakePackageManager();

setupCamsTest();

async function doctor(argv: string[] = []) {
  const result = await runCommand(Doctor, ["--json", ...argv]);
  return { ...result, json: JSON.parse(result.stdout) };
}

type Check = { name: string; scope: string; status: string };

/** The checks that call the service. */
function liveChecks(json: { checks: Check[] }) {
  return json.checks.filter(({ scope }) => scope === "live");
}

/** The name and status of each check that calls the service. */
function statuses(json: { checks: Check[] }) {
  return liveChecks(json).map(({ name, status }) => `${name}: ${status}`);
}

describe("aio commerce app doctor", () => {
  // The local checks pass in a project that sync just wrote.
  beforeEach(async () => {
    linkPackage(projectDir);
    await runCommand(Sync);
  });

  test.each([
    { currentStatus: "INSTALLED", lifecycle: "pass" },
    { currentStatus: "UPGRADE_AVAILABLE", lifecycle: "warn" },
  ] as const)(
    "exits with 0 when no check fails ($currentStatus)",
    async ({ currentStatus, lifecycle }) => {
      serveAssociation();
      serve("get", "", () => HttpResponse.json(extension(currentStatus)));

      const { exitCode, json } = await doctor();

      expect(exitCode).toBe(0);
      expect(statuses(json)).toEqual([
        "workspace: pass",
        "login: pass",
        "association: pass",
        `lifecycle: ${lifecycle}`,
      ]);
    },
  );

  test.each([
    {
      arrange: serveNoAssociation,
      case: "the workspace has no association",
      remediation: "aio commerce app associate",
      statuses: [
        "workspace: pass",
        "login: pass",
        "association: fail",
        "lifecycle: skip",
      ],
    },
    {
      arrange: () =>
        stubAioConfigEnv({
          AIO_PROJECT_ID: undefined,
          AIO_PROJECT_ORG_IMS__ORG__ID: undefined,
          AIO_PROJECT_WORKSPACE_ID: undefined,
          AIO_PROJECT_WORKSPACE_NAME: undefined,
        }),
      case: "no workspace is selected",
      remediation: "aio app use",
      statuses: [
        "workspace: fail",
        "login: skip",
        "association: skip",
        "lifecycle: skip",
      ],
    },
  ])(
    "exits with 1 and skips the later checks when $case",
    async ({ arrange, remediation, statuses: expected }) => {
      arrange();

      const { exitCode, json } = await doctor();

      expect(exitCode).toBe(1);
      expect(statuses(json)).toEqual(expected);
      expect(
        liveChecks(json).find(({ status }) => status === "fail"),
      ).toHaveProperty("remediation", expect.stringContaining(remediation));
    },
  );

  test("fails the association check when --instance names another instance", async () => {
    serveAssociation();
    serve("get", "", () => HttpResponse.json(extension("INSTALLED")));

    const { exitCode, json } = await doctor([
      "--instance",
      "https://other.example.com",
    ]);

    expect(exitCode).toBe(1);
    expect(liveChecks(json)[2]).toMatchObject({
      message: expect.stringContaining("https://other.example.com"),
      status: "fail",
    });
  });
});
