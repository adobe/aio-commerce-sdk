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

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import {
  withChdir,
  withTempFiles,
} from "@aio-commerce-sdk/scripting-utils/filesystem";
import { HttpResponse, http } from "msw";
import { setupServer } from "msw/node";
import { minVersion } from "semver";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vitest";

import Init from "#commands/commerce/app/init";
import { runPackageManagerProcess } from "#project/package-manager-process";
import {
  CATALOG_URL,
  ESCAPED_FILE,
  serveCatalog,
  serveRepository,
} from "#test/fixtures/github";
import { linkPackage } from "#test/fixtures/lib-app";
import {
  fixtureFiles,
  readFileTree,
  readProjectFile,
} from "#test/fixtures/project";
import { runCommand } from "#test/fixtures/run-command";

// Running the package manager spawns a process, which the tests replace: installing links the packed lib-app and writes a package.json for every other declared package.
/* oxlint-disable landmines/no-test-doubles -- process boundary, see tests.md */
vi.mock(import("#project/package-manager-process"), () => ({
  runPackageManagerProcess: vi.fn<typeof runPackageManagerProcess>(),
}));
/* oxlint-enable landmines/no-test-doubles */

const REPOSITORY = "adobe/commerce-checkout-starter-kit";

const github = setupServer();

/** Installs what the project's package.json declares: the packed lib-app, and a package.json at the lowest version of its range for any other package. */
function installDeclared(projectDir: string) {
  linkPackage(projectDir);

  const { dependencies, devDependencies } = JSON.parse(
    readFileSync(join(projectDir, "package.json"), "utf8"),
  );

  for (const [name, range] of Object.entries<string>({
    ...dependencies,
    ...devDependencies,
  })) {
    const dir = join(projectDir, "node_modules", name);

    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
      writeFileSync(
        join(dir, "package.json"),
        JSON.stringify({ name, version: minVersion(range)?.version }),
      );
    }
  }
}

async function initIn(
  folders: string[],
  argv: string[],
  check: (
    projectDir: string,
    result: Awaited<ReturnType<typeof runCommand>>,
  ) => Promise<void> | void,
) {
  return withTempFiles(await fixtureFiles(...folders), async (projectDir) => {
    const result = await withChdir(projectDir, () => runCommand(Init, argv));
    await check(projectDir, result);
  });
}

describe("aio commerce app init --template", () => {
  beforeAll(() => github.listen({ onUnhandledFrame: "error" }));

  beforeEach(() => {
    vi.stubEnv("DEBUG", undefined);
    vi.mocked(runPackageManagerProcess).mockReset();
    // oxlint-disable-next-line landmines/no-test-doubles -- process boundary, see tests.md
    vi.mocked(runPackageManagerProcess).mockImplementation(
      (_command, _args, cwd) => {
        installDeclared(cwd);
        return true;
      },
    );
  });

  afterEach(() => {
    github.resetHandlers();
    vi.unstubAllEnvs();
  });

  afterAll(() => github.close());

  test("copies the template's folder without the entries that point outside it and finishes the init", async () => {
    github.use(await serveCatalog(), await serveRepository(REPOSITORY));

    await initIn(
      [],
      ["--template", "remote-only", "--name", "My App"],
      async (projectDir, { exitCode }) => {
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
      },
    );
  });

  test("names the app in the template's config and package.json", async () => {
    github.use(await serveCatalog(), await serveRepository(REPOSITORY));

    await initIn(
      [],
      ["--template", "remote-only", "--name", "My App"],
      async (projectDir) => {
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
      },
    );
  });

  test("uses the catalog shipped with the plugin when GitHub doesn't serve one", async () => {
    github.use(
      http.get(CATALOG_URL, () => new HttpResponse(null, { status: 404 })),
      await serveRepository(REPOSITORY),
    );

    await initIn(
      [],
      ["--template", "payment-method", "--name", "My App"],
      async (projectDir, { exitCode }) => {
        expect(exitCode).toBe(0);
        await expect(
          readProjectFile(projectDir, "src/validate-payment.js"),
        ).resolves.toContain("export function main()");
      },
    );
  });

  test("exits with 1 and writes nothing when a file of the template exists", async () => {
    github.use(await serveCatalog(), await serveRepository(REPOSITORY));

    await initIn(
      ["projects/package-json"],
      ["--template", "remote-only", "--name", "My App"],
      async (projectDir, { exitCode, stderr }) => {
        expect(exitCode).toBe(1);
        expect(stderr).toContain(
          "The remote-only template would overwrite files in",
        );
        expect(stderr).toContain("- package.json");
        await expect(
          readProjectFile(projectDir, "app.commerce.config.ts"),
        ).resolves.toBeUndefined();
        expect(runPackageManagerProcess).not.toHaveBeenCalled();
      },
    );
  });

  test("exits with 3 when the repository has no folder for the template", async () => {
    github.use(await serveCatalog(), await serveRepository(REPOSITORY));

    await initIn(
      [],
      ["--template", "missing", "--name", "My App"],
      (_projectDir, { exitCode, stderr }) => {
        expect(exitCode).toBe(3);
        expect(stderr).toContain(
          "https://github.com/adobe/commerce-checkout-starter-kit/tree/HEAD/apps/missing has no files.",
        );
      },
    );
  });

  test("exits with 1 when the template can't be downloaded", async () => {
    github.use(
      await serveCatalog(),
      http.get(
        `https://codeload.github.com/${REPOSITORY}/tar.gz/HEAD`,
        () => new HttpResponse(null, { status: 403 }),
      ),
    );

    await initIn(
      [],
      ["--template", "remote-only", "--name", "My App"],
      (_projectDir, { exitCode, stderr }) => {
        expect(exitCode).toBe(1);
        expect(stderr).toContain(
          "Check the connection to github.com, then try again.",
        );
      },
    );
  });

  test("exits with 3 when no template has the name", async () => {
    github.use(await serveCatalog());

    await initIn(
      [],
      ["--template", "unknown", "--name", "My App"],
      (_projectDir, { exitCode, stderr }) => {
        expect(exitCode).toBe(3);
        expect(stderr).toContain("There is no template named unknown.");
        expect(stderr).toContain(
          "Use one of: remote-only, missing, outdated. For a folder of another GitHub repository, pass github:<owner>/<repo>/<path>.",
        );
      },
    );
  });

  test("downloads a template of the catalog at the ref after #", async () => {
    github.use(
      await serveCatalog(),
      await serveRepository(REPOSITORY, "feature/new-step"),
    );

    await initIn(
      [],
      ["--template", "remote-only#feature/new-step", "--name", "My App"],
      async (projectDir, { exitCode }) => {
        expect(exitCode).toBe(0);
        await expect(
          readProjectFile(projectDir, "src/validate-payment.js"),
        ).resolves.toContain("export function main()");
      },
    );
  });

  test("downloads a folder of any GitHub repository after github:, without reading the catalog", async () => {
    github.use(await serveRepository("my-org/my-fork", "v1.2.0"));

    await initIn(
      [],
      [
        "--template",
        "github:my-org/my-fork/apps/payment-method#v1.2.0",
        "--name",
        "My App",
      ],
      async (projectDir, { exitCode }) => {
        expect(exitCode).toBe(0);
        await expect(
          readProjectFile(projectDir, "src/validate-payment.js"),
        ).resolves.toContain("export function main()");
      },
    );
  });

  test("exits with 2 before downloading when the name is missing and there is no terminal", async () => {
    github.use(await serveCatalog());

    await initIn(
      [],
      ["--template", "remote-only"],
      (_projectDir, { exitCode, stderr }) => {
        expect(exitCode).toBe(2);
        expect(stderr).toContain("Pass --name.");
      },
    );
  });

  test("exits with 1 and writes nothing when the lock file of the template's package manager pins a lib-app the plugin can't read", async () => {
    github.use(await serveCatalog(), await serveRepository(REPOSITORY));

    await initIn(
      [],
      ["--template", "outdated", "--name", "My App"],
      async (projectDir, { exitCode, stderr }) => {
        expect(exitCode).toBe(1);
        expect(stderr).toContain(
          "The outdated template's npm lock file pins @adobe/aio-commerce-lib-app 2.0.0, and this plugin needs 2.3.0 or later.",
        );
        expect(stderr).toContain(
          "The template must be updated to @adobe/aio-commerce-lib-app 2.3.0 or later.",
        );
        await expect(readFileTree(projectDir)).resolves.toEqual({});
        expect(runPackageManagerProcess).not.toHaveBeenCalled();
      },
    );
  });

  test("exits with 1 before downloading in a folder of an app project", async () => {
    github.use(await serveCatalog());

    await withTempFiles(
      await fixtureFiles("projects/app-with-src"),
      async (projectDir) => {
        const { exitCode, stderr } = await withChdir(
          join(projectDir, "src"),
          () => runCommand(Init, ["--template", "remote-only", "--name", "A"]),
        );

        expect(exitCode).toBe(1);
        expect(stderr).toContain("is already an app project");
        expect(stderr).toContain(
          "Run `aio commerce app init` without --template to finish setting up that project",
        );
      },
    );
  });

  test("finishes a project from a template again without changing anything", async () => {
    github.use(await serveCatalog(), await serveRepository(REPOSITORY));

    await initIn(
      [],
      ["--template", "remote-only", "--name", "My App"],
      async (projectDir) => {
        const files = await readFileTree(projectDir);
        vi.mocked(runPackageManagerProcess).mockClear();

        const { exitCode } = await withChdir(projectDir, () =>
          runCommand(Init),
        );

        expect(exitCode).toBe(0);
        await expect(readFileTree(projectDir)).resolves.toEqual(files);
        expect(runPackageManagerProcess).not.toHaveBeenCalled();
      },
    );
  });
});
