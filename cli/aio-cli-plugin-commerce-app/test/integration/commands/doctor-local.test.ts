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

import {
  withChdir,
  withTempFiles,
} from "@aio-commerce-sdk/scripting-utils/filesystem";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import Doctor from "#commands/commerce/app/doctor";
import Sync from "#commands/commerce/app/sync";
import { withProject } from "#test/fixtures/project";
import { runCommand } from "#test/fixtures/run-command";

import type { ProjectDescription } from "@adobe/aio-commerce-lib-app/project";

// Running the package manager spawns a process, which the tests replace.
vi.mock("#project/package-manager-process", () => ({
  runPackageManagerProcess: vi.fn(() => true),
}));

const EXT_CONFIG = "src/commerce-extensibility-1/ext.config.yaml";
const APP_CONFIG = `extensions:\n  commerce/extensibility/1:\n    $include: ${EXT_CONFIG}\n`;

type Check = {
  message: string;
  name: string;
  remediation?: string;
  status: string;
};

async function doctorLocal() {
  const result = await runCommand(Doctor, ["--local", "--json"]);
  const { checks } = JSON.parse(result.stdout) as { checks: Check[] };
  return { checks, exitCode: result.exitCode };
}

function check(checks: Check[], name: string) {
  return checks.find((item) => item.name === name);
}

describe("aio commerce app doctor --local", () => {
  beforeEach(() => {
    vi.stubEnv("AIO_COMMERCE_CONFIG_ENCRYPTION_KEY", undefined);
    vi.stubEnv("DEBUG", undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test("fails the drift check with the files sync would change, and passes it after a sync", async () => {
    const description: Partial<ProjectDescription> = {
      files: {
        generated: { "generated.js": "export {};\n" },
        obsolete: [],
        scaffolds: [],
      },
      package: { imports: { "#a": "./a.js" } },
    };

    await withProject({}, { description }, async () => {
      const before = await doctorLocal();
      expect(before.exitCode).toBe(1);
      expect(check(before.checks, "drift")).toEqual({
        message: "Sync would change 2 file(s):\n- generated.js\n- package.json",
        name: "drift",
        remediation: "Run `aio commerce app sync`.",
        scope: "local",
        status: "fail",
      });

      await runCommand(Sync);
      const after = await doctorLocal();

      expect(after.exitCode).toBe(0);
      expect(
        after.checks.map(({ name, status }) => `${name}: ${status}`),
      ).toEqual([
        "drift: pass",
        "action-references: pass",
        "encryption-key: pass",
        "webpack: pass",
      ]);
    });
  });

  test("doesn't count a JSON file that differs only in its formatting as drift", async () => {
    const description: Partial<ProjectDescription> = {
      files: {
        generated: { "manifest.json": '{\n  "id": "my-app"\n}' },
        obsolete: [],
        scaffolds: [],
      },
    };

    await withProject(
      { "manifest.json": '{"id":"my-app"}\n' },
      { description },
      async () => {
        const { checks } = await doctorLocal();

        expect(check(checks, "drift")?.status).toBe("pass");
      },
    );
  });

  test("fails when a referenced runtime action doesn't work", async () => {
    const description: Partial<ProjectDescription> = {
      actionReferences: [
        {
          action: "my-pkg/missing",
          configPath: "eventing.commerce.0.events.0.runtimeActions.0",
          extensionPointId: "commerce/extensibility/1",
          web: false,
        },
        {
          action: "my-pkg/no-file",
          configPath: "eventing.commerce.0.events.1.runtimeActions.0",
          extensionPointId: "commerce/extensibility/1",
          web: false,
        },
        {
          action: "my-pkg/not-web",
          configPath: "webhooks.0.runtimeAction",
          extensionPointId: "commerce/extensibility/1",
          web: true,
        },
        {
          action: "my-pkg/works",
          configPath: "webhooks.1.runtimeAction",
          extensionPointId: "commerce/extensibility/1",
          web: true,
        },
      ],
    };

    const extConfig = [
      "runtimeManifest:",
      "  packages:",
      "    my-pkg:",
      "      actions:",
      "        no-file:",
      "          function: actions/no-file.js",
      "        not-web:",
      "          function: actions/action.js",
      "        works:",
      "          function: actions/action.js",
      "          web: yes",
      "",
    ].join("\n");

    await withProject(
      {
        "app.config.yaml": APP_CONFIG,
        [EXT_CONFIG]: extConfig,
        "src/commerce-extensibility-1/actions/action.js": "",
      },
      { description },
      async () => {
        const { checks, exitCode } = await doctorLocal();

        expect(exitCode).toBe(1);
        expect(check(checks, "action-references")).toMatchObject({
          message: [
            "app.commerce.config references runtime actions that don't work:",
            '- eventing.commerce.0.events.0.runtimeActions.0: Runtime action "my-pkg/missing" is not declared under "runtimeManifest.packages" of commerce/extensibility/1',
            `- eventing.commerce.0.events.1.runtimeActions.0: Runtime action "my-pkg/no-file" points to "src/commerce-extensibility-1/actions/no-file.js" in ${EXT_CONFIG}, which does not exist`,
            `- webhooks.0.runtimeAction: Runtime action "my-pkg/not-web" must be a web action (set "web: yes" in ${EXT_CONFIG})`,
          ].join("\n"),
          status: "fail",
        });
      },
    );
  });

  test("fails when a config field is a password and the encryption key is missing", async () => {
    await withProject(
      {},
      { description: { after: { encryptionKey: true } } },
      async () => {
        const { checks } = await doctorLocal();

        expect(check(checks, "encryption-key")).toMatchObject({
          remediation:
            "Run `aio commerce app config encryption setup` to generate one.",
          status: "fail",
        });
      },
    );
  });

  test("warns when sync can't check the webpack config for TypeScript actions", async () => {
    await withProject(
      { "webpack-config.js": "module.exports = () => ({});\n" },
      { description: { typeScriptActions: true } },
      async () => {
        const { checks } = await doctorLocal();

        expect(check(checks, "webpack")?.status).toBe("warn");
        expect(check(checks, "webpack")?.remediation).toContain(
          'loader: "ts-loader"',
        );
      },
    );
  });

  test("fails the lib-app check and skips the others when the project has no lib-app", async () => {
    await withTempFiles(
      { "app.commerce.config.ts": "" },
      async (projectDir) => {
        const { checks, exitCode } = await withChdir(projectDir, () =>
          doctorLocal(),
        );

        expect(exitCode).toBe(1);
        expect(checks.map(({ name, status }) => `${name}: ${status}`)).toEqual([
          "lib-app: fail",
          "drift: skip",
          "action-references: skip",
          "encryption-key: skip",
          "webpack: skip",
        ]);
      },
    );
  });
});
