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

import { existsSync, realpathSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import {
  withChdir,
  withTempFiles,
} from "@aio-commerce-sdk/test-utils/filesystem";
import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { afterAll, afterEach, beforeAll, describe, expect, test } from "vitest";

import Init from "#commands/app/init/index";
import {
  CATALOG_URL,
  ESCAPED_FILE,
  serveCatalog,
  serveRepository,
} from "#test/fixtures/github";
import {
  APP_PROJECT,
  FIXTURES_DIR,
  readFileTree,
  readProjectFile,
  withProject,
} from "#test/fixtures/project";
import { runCommand } from "#test/fixtures/run-command";
import { useFakePackageManager } from "#test/setup/package-manager";

const packageManager = useFakePackageManager({ install: true });

const REPOSITORY = "adobe/commerce-checkout-starter-kit";

const github = setupServer();

describe("aio commerce app init --template", () => {
  beforeAll(() => github.listen({ onUnhandledFrame: "error" }));

  afterEach(() => {
    github.resetHandlers();
  });

  afterAll(() => github.close());

  test("copies the template's folder without the entries that point outside it and finishes the init", async () => {
    github.use(
      await serveCatalog(),
      await serveRepository(REPOSITORY, { unsafeEntries: true }),
    );

    await withTempFiles({}, async (projectDir) => {
      const { exitCode } = await withChdir(projectDir, () =>
        runCommand(Init, ["--template", "remote-only", "--name", "My App"]),
      );

      expect(exitCode).toBe(0);
      const paths = Object.keys(await readFileTree(projectDir));
      expect(paths).toEqual(
        expect.arrayContaining([
          ".env",
          "app.commerce.config.ts",
          "app.config.yaml",
          "package-lock.json",
          "package.json",
          "src/validate-payment.js",
        ]),
      );
      expect(paths.filter((path) => path.includes(ESCAPED_FILE))).toEqual([]);
      expect(existsSync(join(projectDir, "../../..", ESCAPED_FILE))).toBe(
        false,
      );
    });
  });

  test("names the app in the template's config and package.json", async () => {
    github.use(await serveCatalog(), await serveRepository(REPOSITORY));

    await withTempFiles({}, async (projectDir) => {
      await withChdir(projectDir, () =>
        runCommand(Init, ["--template", "remote-only", "--name", "My App"]),
      );

      const files = await readFileTree(projectDir);
      const config = files["app.commerce.config.ts"];

      expect(config).toContain('displayName: "My App",');
      expect(config).toContain('id: "my-app",');
      expect(config).toContain(
        'description: "Validates payments at checkout.",',
      );
      expect(config.endsWith("});\n")).toBe(true);
      expect(JSON.parse(files["package.json"])).toMatchObject({
        name: "my-app",
      });
    });
  });

  test("uses the catalog shipped with the plugin when GitHub doesn't serve one", async () => {
    github.use(
      http.get(CATALOG_URL, () => new HttpResponse(null, { status: 404 })),
      await serveRepository(REPOSITORY),
    );

    await withTempFiles({}, async (projectDir) => {
      const { exitCode } = await withChdir(projectDir, () =>
        runCommand(Init, ["--template", "payment-method", "--name", "My App"]),
      );

      expect(exitCode).toBe(0);
      await expect(
        readProjectFile(projectDir, "src/validate-payment.js"),
      ).resolves.toContain("export function main()");
    });
  });

  test("exits with 1 and writes nothing when a file of the template exists", async () => {
    github.use(await serveCatalog(), await serveRepository(REPOSITORY));

    await withTempFiles({ "package.json": "{}\n" }, async (projectDir) => {
      const { exitCode, stderr } = await withChdir(projectDir, () =>
        runCommand(Init, [
          "--template",
          "remote-only",
          "--name",
          "My App",
          "--yes",
        ]),
      );

      expect(exitCode).toBe(1);
      expect(stderr).toContain("package.json");
      await expect(
        readProjectFile(projectDir, "app.commerce.config.ts"),
      ).resolves.toBeUndefined();
      await expect(packageManager.runs()).resolves.toEqual([]);
    });
  });

  test("exits with 3 when the repository has no folder for the template", async () => {
    github.use(await serveCatalog(), await serveRepository(REPOSITORY));

    await withTempFiles({}, async (projectDir) => {
      const { exitCode, stderr } = await withChdir(projectDir, () =>
        runCommand(Init, ["--template", "missing", "--name", "My App"]),
      );

      expect(exitCode).toBe(3);
      expect(stderr).toContain(
        "https://github.com/adobe/commerce-checkout-starter-kit/tree/HEAD/apps/missing",
      );
    });
  });

  test("exits with 1 when the template can't be downloaded", async () => {
    github.use(
      await serveCatalog(),
      http.get(
        `https://codeload.github.com/${REPOSITORY}/tar.gz/HEAD`,
        () => new HttpResponse(null, { status: 403 }),
      ),
    );

    await withTempFiles({}, async (projectDir) => {
      const { exitCode, stderr } = await withChdir(projectDir, () =>
        runCommand(Init, ["--template", "remote-only", "--name", "My App"]),
      );

      expect(exitCode).toBe(1);
      expect(stderr).toContain(
        "https://github.com/adobe/commerce-checkout-starter-kit",
      );
    });
  });

  test("exits with 3 when no template has the name", async () => {
    github.use(await serveCatalog());

    await withTempFiles({}, async (projectDir) => {
      const { exitCode, stderr } = await withChdir(projectDir, () =>
        runCommand(Init, ["--template", "unknown", "--name", "My App"]),
      );

      expect(exitCode).toBe(3);
      for (const fact of [
        "unknown",
        "remote-only",
        "missing",
        "outdated",
        "github:<owner>/<repo>/<path>",
      ]) {
        expect(stderr).toContain(fact);
      }
    });
  });

  test("downloads a template of the catalog at the ref after #", async () => {
    github.use(
      await serveCatalog(),
      await serveRepository(REPOSITORY, { ref: "feature/new-step" }),
    );

    await withTempFiles({}, async (projectDir) => {
      const { exitCode } = await withChdir(projectDir, () =>
        runCommand(Init, [
          "--template",
          "remote-only#feature/new-step",
          "--name",
          "My App",
        ]),
      );

      expect(exitCode).toBe(0);
      await expect(
        readProjectFile(projectDir, "src/validate-payment.js"),
      ).resolves.toContain("export function main()");
    });
  });

  test("downloads the template at the ref --ref names", async () => {
    github.use(
      await serveCatalog(),
      await serveRepository(REPOSITORY, { ref: "aio-commerce-cli" }),
    );

    await withTempFiles({}, async (projectDir) => {
      const { exitCode } = await withChdir(projectDir, () =>
        runCommand(Init, [
          "--template",
          "remote-only",
          "--ref",
          "aio-commerce-cli",
          "--name",
          "My App",
        ]),
      );

      expect(exitCode).toBe(0);
      await expect(
        readProjectFile(projectDir, "src/validate-payment.js"),
      ).resolves.toContain("export function main()");
    });
  });

  test("exits with 2 and writes nothing when --ref and the ref after # differ", async () => {
    github.use(await serveCatalog());

    await withTempFiles({}, async (projectDir) => {
      const { exitCode, stderr } = await withChdir(projectDir, () =>
        runCommand(Init, [
          "--template",
          "remote-only#main",
          "--ref",
          "aio-commerce-cli",
          "--name",
          "My App",
        ]),
      );

      expect(exitCode).toBe(2);
      expect(stderr).toContain("--ref");
      expect(stderr).toContain("aio-commerce-cli");
      await expect(readFileTree(projectDir)).resolves.toEqual({});
    });
  });

  test("downloads a folder of any GitHub repository after github:, without reading the catalog", async () => {
    github.use(await serveRepository("my-org/my-fork", { ref: "v1.2.0" }));

    await withTempFiles({}, async (projectDir) => {
      const { exitCode } = await withChdir(projectDir, () =>
        runCommand(Init, [
          "--template",
          "github:my-org/my-fork/apps/payment-method#v1.2.0",
          "--name",
          "My App",
        ]),
      );

      expect(exitCode).toBe(0);
      await expect(
        readProjectFile(projectDir, "src/validate-payment.js"),
      ).resolves.toContain("export function main()");
    });
  });

  test("exits with 2 before downloading when the name is missing and there is no terminal", async () => {
    github.use(await serveCatalog());

    await withTempFiles({}, async (projectDir) => {
      const { exitCode, stderr } = await withChdir(projectDir, () =>
        runCommand(Init, ["--template", "remote-only"]),
      );

      expect(exitCode).toBe(2);
      expect(stderr).toContain("--name");
    });
  });

  test("exits with 1 and writes nothing when the lock file of the template's package manager pins a lib-app the plugin can't read", async () => {
    github.use(await serveCatalog(), await serveRepository(REPOSITORY));

    await withTempFiles({}, async (projectDir) => {
      const { exitCode, stderr } = await withChdir(projectDir, () =>
        runCommand(Init, ["--template", "outdated", "--name", "My App"]),
      );

      expect(exitCode).toBe(1);
      expect(stderr).toContain("@adobe/aio-commerce-lib-app 2.0.0");
      expect(stderr).toContain("3.0.0");
      await expect(readFileTree(projectDir)).resolves.toEqual({});
      await expect(packageManager.runs()).resolves.toEqual([]);
    });
  });

  test("installs with a --package-manager that the template's lock file doesn't belong to, without that lock file, its pin or a packageManager field for another", async () => {
    github.use(await serveCatalog(), await serveRepository(REPOSITORY));

    await withTempFiles({}, async (projectDir) => {
      const { exitCode } = await withChdir(projectDir, () =>
        runCommand(Init, [
          "--template",
          "outdated",
          "--name",
          "My App",
          "--pm",
          "pnpm",
        ]),
      );

      expect(exitCode).toBe(0);
      const files = await readFileTree(projectDir);
      expect(Object.keys(files)).not.toContain("package-lock.json");
      expect(JSON.parse(files["package.json"] ?? "")).not.toHaveProperty(
        "packageManager",
      );
      const runs = await packageManager.runs();
      expect(runs.map(({ args, command }) => [command, ...args])).toEqual([
        ["pnpm", "--version"],
        ["pnpm", "i"],
        ["pnpm", "i"],
      ]);
    });
  });

  test("installs from the template's lock file with the --package-manager it belongs to", async () => {
    github.use(await serveCatalog(), await serveRepository(REPOSITORY));

    await withTempFiles({}, async (projectDir) => {
      const { exitCode } = await withChdir(projectDir, () =>
        runCommand(Init, [
          "--template",
          "remote-only",
          "--name",
          "My App",
          "--pm",
          "npm",
        ]),
      );

      expect(exitCode).toBe(0);
      await expect(
        readProjectFile(projectDir, "package-lock.json"),
      ).resolves.toBe(
        await readFile(
          join(
            FIXTURES_DIR,
            "templates/repository/apps/payment-method/package-lock.json",
          ),
          "utf8",
        ),
      );
      const runs = await packageManager.runs();
      expect(runs.map(({ args, command }) => [command, ...args])).toEqual([
        ["npm", "--version"],
        ["npm", "i"],
        ["npm", "i"],
      ]);
    });
  });

  test("exits with 1 before downloading in a folder of an app project", async () => {
    github.use(await serveCatalog());

    await withProject(
      { ...APP_PROJECT, "src/index.js": 'export const name = "app";\n' },
      async (projectDir) => {
        const { exitCode, stderr } = await withChdir(
          join(projectDir, "src"),
          () =>
            runCommand(Init, [
              "--template",
              "remote-only",
              "--name",
              "A",
              "--yes",
            ]),
        );

        expect(exitCode).toBe(1);
        expect(stderr).toContain(realpathSync(projectDir));
        expect(stderr).toContain("aio commerce app init");
      },
    );
  });

  test("finishes a project from a template again without changing anything", async () => {
    github.use(await serveCatalog(), await serveRepository(REPOSITORY));

    await withTempFiles({}, async (projectDir) => {
      await withChdir(projectDir, () =>
        runCommand(Init, ["--template", "remote-only", "--name", "My App"]),
      );

      const files = await readFileTree(projectDir);
      const runs = await packageManager.runs();

      const { exitCode } = await withChdir(projectDir, () =>
        runCommand(Init, ["--yes"]),
      );

      expect(exitCode).toBe(0);
      await expect(readFileTree(projectDir)).resolves.toEqual(files);
      await expect(packageManager.runs()).resolves.toEqual(runs);
    });
  });
});
