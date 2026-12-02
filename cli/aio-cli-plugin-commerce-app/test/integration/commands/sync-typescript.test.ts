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

import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import Sync from "#commands/commerce/app/sync";
import { readProjectFile, withProject } from "#test/fixtures/project";
import { runCommand } from "#test/fixtures/run-command";

// Running the package manager spawns a process, which the tests replace.
vi.mock("#project/package-manager-process", () => ({
  runPackageManagerProcess: vi.fn(() => true),
}));

const TYPESCRIPT = { description: { typeScriptActions: true } };

const RULE = [
  "      {",
  "        exclude: /node_modules/u,",
  "        test: /\\.[cm]?tsx?$/u,",
  "        use: {",
  '          loader: "ts-loader",',
  "          options: { compilerOptions: { noEmit: false } },",
  "        },",
  "      },",
];

describe("aio commerce app sync with TypeScript actions", () => {
  beforeEach(() => {
    vi.stubEnv("DEBUG", undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  test("creates webpack-config.cjs with the TypeScript rule and declares its loader", async () => {
    await withProject({}, TYPESCRIPT, async (projectDir) => {
      await runCommand(Sync);

      expect(await readProjectFile(projectDir, "webpack-config.cjs")).toBe(
        [
          '"use strict";',
          "",
          "module.exports = {",
          "  module: {",
          "    rules: [",
          ...RULE,
          "    ],",
          "  },",
          "  resolve: {",
          "    extensionAlias: {",
          '      ".cjs": [".cjs", ".cts"],',
          '      ".js": [".js", ".ts"],',
          '      ".mjs": [".mjs", ".mts"],',
          "    },",
          '    extensions: [".ts", ".tsx", ".mts", ".cts"],',
          "  },",
          "};",
          "",
        ].join("\n"),
      );
      expect(
        JSON.parse((await readProjectFile(projectDir, "package.json")) ?? ""),
      ).toEqual({ devDependencies: { "ts-loader": "^9.6.2" } });
    });
  });

  test("adds the rule to a webpack-config.js that exports an object literal", async () => {
    const config = [
      "// My webpack settings",
      "module.exports = {",
      '  module: { rules: [{ test: /\\.css$/u, use: "css-loader" }] },',
      '  resolve: { extensions: [".js"] },',
      "};",
      "",
    ].join("\n");

    await withProject(
      { "webpack-config.js": config },
      TYPESCRIPT,
      async (projectDir) => {
        await runCommand(Sync);

        expect(await readProjectFile(projectDir, "webpack-config.js")).toBe(
          [
            "// My webpack settings",
            "module.exports = {",
            "  module: {",
            "    rules: [",
            '      { test: /\\.css$/u, use: "css-loader" },',
            ...RULE,
            "    ],",
            "  },",
            '  resolve: { extensions: [".js"] },',
            "};",
            "",
          ].join("\n"),
        );
      },
    );
  });

  test("leaves a webpack config with a TypeScript rule as it is", async () => {
    const config =
      'export default { module: { rules: [{ test: /\\.tsx?$/u, loader: "esbuild-loader" }] } };\n';

    await withProject(
      { "webpack-config.js": config },
      TYPESCRIPT,
      async (projectDir) => {
        await runCommand(Sync);

        expect(await readProjectFile(projectDir, "webpack-config.js")).toBe(
          config,
        );
        expect(await readProjectFile(projectDir, "package.json")).toBe("{}\n");
      },
    );
  });

  test("prints the rule when the webpack config doesn't export an object literal", async () => {
    const config = "module.exports = (env) => ({ mode: env.mode });\n";

    await withProject(
      { "webpack-config.cjs": config },
      TYPESCRIPT,
      async (projectDir) => {
        const { exitCode, stdout } = await runCommand(Sync);

        expect(exitCode).toBe(0);
        expect(stdout).toContain(
          "webpack-config.cjs doesn't export an object literal, so sync can't add the rule that compiles TypeScript actions.",
        );
        expect(stdout).toContain('loader: "ts-loader"');
        expect(await readProjectFile(projectDir, "webpack-config.cjs")).toBe(
          config,
        );
      },
    );
  });
});
