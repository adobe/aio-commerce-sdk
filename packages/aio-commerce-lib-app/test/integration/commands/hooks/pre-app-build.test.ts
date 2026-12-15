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

import { existsSync, readFileSync } from "node:fs";
import { appendFile, mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import consola from "consola";
import { afterEach, describe, expect, test, vi } from "vitest";
import { parse } from "yaml";

import {
  APP_CONFIG_FILE,
  BACKEND_UI_V2_EXTENSION_POINT_ID,
  CONFIGURATION_EXTENSION_POINT_ID,
  EXTENSIBILITY_EXTENSION_POINT_ID,
  getExtensionPointFolderPath,
  INSTALL_YAML_FILE,
} from "#commands/constants";
import { run as generateActions } from "#commands/generate/actions/main";
import { run as generateSchema } from "#commands/generate/schema/main";
import { exec, run } from "#commands/hooks/pre-app-build";
import {
  getExtConfigPath,
  getManifestPath,
  getRuntimeAppConfigPath,
  getSchemaPath,
} from "#commands/utils";
import { makeTemplateFiles } from "#test/fixtures/commands";
import {
  configWithAdminUiMenu,
  configWithAdminUiSingleGrid,
  configWithBusinessConfig,
  configWithCommerceEventing,
  configWithFullAdminUiV2,
  configWithWorkerMassActions,
  minimalValidConfig,
} from "#test/fixtures/config";
import {
  businessConfigActionFile,
  EMPTY_PROJECT,
  extensibilityActionFile,
  INVALID_PROJECT,
  MINIMAL_PROJECT,
  MINIMAL_PROJECT_WITH_NAMED_EXPORT,
  makeAppConfigFile,
  makeExtConfigFile,
  makeProjectFiles,
  ORDERED_EXTENSION_POINTS,
  referencedRuntimeActions,
  withTempProject,
} from "#test/fixtures/project";

import type { CommerceAppConfigOutputModel } from "#config/schema/app";

const { mockSpawnSync } = vi.hoisted(() => ({
  mockSpawnSync: vi.fn((..._args: unknown[]) => ({ status: 0 })),
}));

vi.mock("node:child_process", () => ({ spawnSync: mockSpawnSync }));

// syncImsCredentials is the external boundary (reads AIO CLI credentials); keep
// it mocked. setNodeEnv stays real so the tests assert the actual .env it writes.
vi.mock("@aio-commerce-sdk/scripting-utils/env", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@aio-commerce-sdk/scripting-utils/env")
  >()),
  syncImsCredentials: vi.fn(),
}));

const ORDER_REWRITTEN_RE =
  /were reordered \(commerce\/backend-ui\/2, commerce\/configuration\/1, commerce\/extensibility\/1\).*one-off/su;

const ENTRIES_ADDED_RE =
  /extension entries were added to (?<files>.+?)\. This build may not use them, so run the build again/su;

const INSTALL_YAML_WITH_ALL_ENTRIES = `extensions:\n${ORDERED_EXTENSION_POINTS.map((id) => `  - extensionPointId: ${id}`).join("\n")}\n`;

const KEPT_EXT_CONFIG_RE = /has changes that lib-app did not generate/u;

const REMOVED_RE = /^Removed/u;

const infoSpy = vi.spyOn(consola, "info").mockImplementation(() => undefined);

const warnSpy = vi.spyOn(consola, "warn").mockImplementation(() => undefined);

const ALL_EXTENSIONS = [
  "extensibility/1",
  "configuration/1",
  "backend-ui/2",
] as const;

/**
 * A config that exercises every extension point at once: eventing for extensibility/1,
 * business config for configuration/1 and adminUi for backend-ui/2.
 */
const configForAllExtensions = {
  ...configWithCommerceEventing,
  ...configWithBusinessConfig,
  ...configWithFullAdminUiV2,
};

/** Project files with a config and a backend-ui/2 ext.config.yaml declaring the actions it references, plus the other extension points' ext.config.yaml files. */
function makeBackendUiProjectFiles(config: CommerceAppConfigOutputModel) {
  return {
    ...makeProjectFiles(config),
    ...OTHER_EXT_CONFIG_FILES,
    ...makeExtConfigFile(
      BACKEND_UI_V2_EXTENSION_POINT_ID,
      [],
      referencedRuntimeActions(config, BACKEND_UI_V2_EXTENSION_POINT_ID),
    ),
  };
}

/** Project files with a config and the ext.config.yaml files that hooks read, for all extension points. */
function makeProjectForAllExtensions() {
  return {
    ...makeBackendUiProjectFiles(configForAllExtensions),
    ...makeTemplateFiles(),
    ...makeExtConfigFile(
      EXTENSIBILITY_EXTENSION_POINT_ID,
      ["app-config", "installation"],
      referencedRuntimeActions(
        configForAllExtensions,
        EXTENSIBILITY_EXTENSION_POINT_ID,
      ),
    ),
    ...makeExtConfigFile(CONFIGURATION_EXTENSION_POINT_ID, ["config"]),
  };
}

/** ext.config.yaml files for the extension points that `app.config.yaml` includes besides backend-ui/2. */
const OTHER_EXT_CONFIG_FILES = {
  ...makeExtConfigFile(EXTENSIBILITY_EXTENSION_POINT_ID, []),
  ...makeExtConfigFile(CONFIGURATION_EXTENSION_POINT_ID, []),
};

describe("commands/hooks/pre-app-build", () => {
  afterEach(() => {
    mockSpawnSync.mockClear();
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  describe("run", () => {
    test("generates manifest and actions for extensibility/1", async () => {
      const actions = ["app-config", "installation"];
      const extensibilityProject = {
        ...makeProjectFiles(configWithCommerceEventing),
        ...makeTemplateFiles(),
        ...makeExtConfigFile(
          EXTENSIBILITY_EXTENSION_POINT_ID,
          actions,
          referencedRuntimeActions(
            configWithCommerceEventing,
            EXTENSIBILITY_EXTENSION_POINT_ID,
          ),
        ),
      };

      await withTempProject(extensibilityProject, async (tempDir) => {
        await run("extensibility/1", tempDir, tempDir);

        const manifestPath = join(tempDir, getManifestPath());
        const appConfigPath = extensibilityActionFile(tempDir, "app-config");
        const installationPath = extensibilityActionFile(
          tempDir,
          "installation",
        );

        expect(existsSync(appConfigPath)).toBe(true);
        expect(existsSync(installationPath)).toBe(true);
        expect(existsSync(manifestPath)).toBe(true);

        const parsed = JSON.parse(await readFile(manifestPath, "utf-8"));
        expect(parsed).toEqual(configWithCommerceEventing);
      });
    });

    test.each(ALL_EXTENSIONS)(
      "refreshes a stale manifest in %s",
      async (extension) => {
        const project = makeProjectForAllExtensions();

        await withTempProject(project, async (tempDir) => {
          const manifestPath = join(tempDir, getManifestPath());
          await mkdir(dirname(manifestPath), { recursive: true });
          await writeFile(manifestPath, JSON.stringify({ stale: true }));

          await run(extension, tempDir, tempDir);

          expect(JSON.parse(await readFile(manifestPath, "utf-8"))).toEqual(
            configForAllExtensions,
          );
        });
      },
    );

    test.each(ALL_EXTENSIONS)(
      "generates the manifest in %s",
      async (extension) => {
        const project = makeProjectForAllExtensions();

        await withTempProject(project, async (tempDir) => {
          const manifestPath = join(tempDir, getManifestPath());
          expect(existsSync(manifestPath)).toBe(false);

          await run(extension, tempDir, tempDir);

          expect(existsSync(manifestPath)).toBe(true);
          expect(JSON.parse(await readFile(manifestPath, "utf-8"))).toEqual(
            configForAllExtensions,
          );
        });
      },
    );

    test.each(ALL_EXTENSIONS)(
      "generates a loadable runtime config module and alias in %s",
      async (extension) => {
        const project = makeProjectForAllExtensions();

        await withTempProject(project, async (tempDir) => {
          await run(extension, tempDir, tempDir);

          // The static runtime module re-exports the manifest, so it must load.
          const runtimeConfigPath = join(tempDir, getRuntimeAppConfigPath());
          expect(existsSync(runtimeConfigPath)).toBe(true);

          const mod = await import(runtimeConfigPath);
          expect(mod.default).toEqual(configForAllExtensions);

          const pkg = JSON.parse(
            await readFile(join(tempDir, "package.json"), "utf-8"),
          );
          expect(pkg.imports["#app.commerce.config"]).toBe(
            "./src/commerce-extensibility-1/.generated/app.commerce.config.js",
          );
        });
      },
    );

    test.each(ALL_EXTENSIONS)(
      "generates the source config passthrough module in %s for a config with named exports",
      async (extension) => {
        const project = {
          ...MINIMAL_PROJECT_WITH_NAMED_EXPORT,
          ...makeTemplateFiles(),
          ...makeExtConfigFile(EXTENSIBILITY_EXTENSION_POINT_ID, []),
          ...makeExtConfigFile(CONFIGURATION_EXTENSION_POINT_ID, []),
        };

        await withTempProject(project, async (tempDir) => {
          await run(extension, tempDir, tempDir);

          // No static manifest is emitted when the config needs the JS module.
          expect(existsSync(join(tempDir, getManifestPath()))).toBe(false);

          const mod = await import(join(tempDir, getRuntimeAppConfigPath()));
          expect(mod.appConfigVersion).toBe("v1");
          expect(mod.default).toEqual(minimalValidConfig);
        });
      },
    );

    test("generates schema and actions for configuration/1", async () => {
      const actions = ["config", "scope-tree"];
      const businessConfigProject = {
        ...makeProjectFiles(configWithBusinessConfig),
        ...makeTemplateFiles(),
        ...makeExtConfigFile(CONFIGURATION_EXTENSION_POINT_ID, actions),
      };

      await withTempProject(businessConfigProject, async (tempDir) => {
        await run("configuration/1", tempDir, tempDir);

        const schemaPath = join(tempDir, getSchemaPath());
        const configActionPath = businessConfigActionFile(tempDir, "config");
        const scopeTreeActionPath = businessConfigActionFile(
          tempDir,
          "scope-tree",
        );

        expect(existsSync(configActionPath)).toBe(true);
        expect(existsSync(scopeTreeActionPath)).toBe(true);
        expect(existsSync(schemaPath)).toBe(true);

        const parsed = JSON.parse(await readFile(schemaPath, "utf-8"));
        expect(parsed).toEqual(configWithBusinessConfig.businessConfig.schema);
      });
    });

    test("writes ext.config.yaml with workerProcess entries for backend-ui/2 when adminUi (grid columns) is configured", async () => {
      await withTempProject(
        makeBackendUiProjectFiles(configWithAdminUiSingleGrid),
        async (tempDir) => {
          await run("backend-ui/2", tempDir);

          const extConfigPath = join(
            tempDir,
            getExtConfigPath(BACKEND_UI_V2_EXTENSION_POINT_ID),
          );

          expect(existsSync(extConfigPath)).toBe(true);

          const content = await readFile(extConfigPath, "utf-8");
          expect(content).toContain("orders/fetch-order-grid-data");
          expect(content).toContain("workerProcess");
        },
      );
    });

    test("generates ext.config.yaml with workerProcess for backend-ui/2 when adminUi has worker mass actions", async () => {
      await withTempProject(
        {
          ...makeBackendUiProjectFiles(configWithFullAdminUiV2),
          ...makeTemplateFiles(),
        },
        async (tempDir) => {
          await run("backend-ui/2", tempDir);

          const extConfigPath = join(
            tempDir,
            getExtConfigPath(BACKEND_UI_V2_EXTENSION_POINT_ID),
          );

          expect(existsSync(extConfigPath)).toBe(true);
          const content = await readFile(extConfigPath, "utf-8");
          expect(content).toContain("workerProcess");
          expect(content).toContain("customers/export-customers");
        },
      );
    });

    test("writes ext.config.yaml with view and web but no workerProcess for backend-ui/2 when only adminUi.menu is configured", async () => {
      await withTempProject(
        {
          ...makeProjectFiles(configWithAdminUiMenu),
          ...makeTemplateFiles(),
        },
        async (tempDir) => {
          await run("backend-ui/2", tempDir);

          const extConfigPath = join(
            tempDir,
            getExtConfigPath(BACKEND_UI_V2_EXTENSION_POINT_ID),
          );

          expect(existsSync(extConfigPath)).toBe(true);

          const content = await readFile(extConfigPath, "utf-8");
          expect(content).toContain("index.html");
          expect(content).toContain("web-src");
          expect(content).not.toContain("workerProcess");

          const webSrcEntrypoint = join(
            tempDir,
            getExtConfigPath(BACKEND_UI_V2_EXTENSION_POINT_ID),
            "..",
            "web-src",
            "index.html",
          );
          expect(existsSync(webSrcEntrypoint)).toBe(true);

          const envContents = readFileSync(join(tempDir, ".env"), "utf8");
          expect(envContents).toContain("NODE_ENV=production");
        },
      );
    });

    test("does not scaffold web-src or write the #web/* alias for backend-ui/2 when adminUi has no view operation", async () => {
      await withTempProject(
        {
          ...makeBackendUiProjectFiles(configWithWorkerMassActions),
          ...makeTemplateFiles(),
        },
        async (tempDir) => {
          await run("backend-ui/2", tempDir);

          const extConfigPath = join(
            tempDir,
            getExtConfigPath(BACKEND_UI_V2_EXTENSION_POINT_ID),
          );

          expect(existsSync(extConfigPath)).toBe(true);

          const content = await readFile(extConfigPath, "utf-8");
          expect(content).toContain("workerProcess");
          expect(content).not.toContain("web-src");

          const webSrcDir = join(
            tempDir,
            getExtConfigPath(BACKEND_UI_V2_EXTENSION_POINT_ID),
            "..",
            "web-src",
          );
          expect(existsSync(webSrcDir)).toBe(false);
          expect(await readFile(join(tempDir, ".env"), "utf-8")).not.toContain(
            "NODE_ENV",
          );

          const pkg = JSON.parse(
            await readFile(join(tempDir, "package.json"), "utf-8"),
          );
          expect(pkg.imports["#web/*"]).toBeUndefined();
          expect(mockSpawnSync).not.toHaveBeenCalled();
        },
      );
    });

    test("does not write ext.config.yaml for backend-ui/2 when adminUi is absent", async () => {
      await withTempProject(MINIMAL_PROJECT, async (tempDir) => {
        await run("backend-ui/2", tempDir);

        const extConfigPath = join(
          tempDir,
          getExtConfigPath(BACKEND_UI_V2_EXTENSION_POINT_ID),
        );

        expect(existsSync(extConfigPath)).toBe(false);
      });
    });

    test("rewrites an out-of-order app.config.yaml, warns once and continues", async () => {
      const wrongOrder = makeAppConfigFile(
        [...ORDERED_EXTENSION_POINTS].reverse(),
      );

      await withTempProject(
        {
          ...makeBackendUiProjectFiles(configWithAdminUiSingleGrid),
          ...OTHER_EXT_CONFIG_FILES,
          ...wrongOrder,
          [INSTALL_YAML_FILE]: INSTALL_YAML_WITH_ALL_ENTRIES,
        },
        async (tempDir) => {
          await expect(run("backend-ui/2", tempDir)).resolves.toBeUndefined();

          expect(await readFile(join(tempDir, APP_CONFIG_FILE), "utf-8")).toBe(
            makeAppConfigFile(ORDERED_EXTENSION_POINTS)[APP_CONFIG_FILE],
          );
          expect(warnSpy).toHaveBeenCalledOnce();
          expect(warnSpy).toHaveBeenCalledWith(
            expect.stringMatching(ORDER_REWRITTEN_RE),
          );
        },
      );
    });

    test("does not warn on a second invocation after the rewrite", async () => {
      const wrongOrder = makeAppConfigFile(
        [...ORDERED_EXTENSION_POINTS].reverse(),
      );

      await withTempProject(
        {
          ...makeBackendUiProjectFiles(configWithAdminUiSingleGrid),
          ...OTHER_EXT_CONFIG_FILES,
          ...wrongOrder,
          [INSTALL_YAML_FILE]: INSTALL_YAML_WITH_ALL_ENTRIES,
        },
        async (tempDir) => {
          await run("backend-ui/2", tempDir);
          warnSpy.mockClear();

          await expect(run("backend-ui/2", tempDir)).resolves.toBeUndefined();
          expect(warnSpy).not.toHaveBeenCalled();
        },
      );
    });

    test("does not write app.config.yaml when the order is right", async () => {
      await withTempProject(
        {
          ...makeBackendUiProjectFiles(configWithAdminUiSingleGrid),
          ...OTHER_EXT_CONFIG_FILES,
          ...makeAppConfigFile(ORDERED_EXTENSION_POINTS),
          [INSTALL_YAML_FILE]: INSTALL_YAML_WITH_ALL_ENTRIES,
        },
        async (tempDir) => {
          const path = join(tempDir, APP_CONFIG_FILE);
          const before = await stat(path);

          await expect(run("backend-ui/2", tempDir)).resolves.toBeUndefined();
          expect((await stat(path)).mtimeMs).toBe(before.mtimeMs);
          expect(warnSpy).not.toHaveBeenCalled();
        },
      );
    });

    test("adds missing entries to app.config.yaml and install.yaml and warns once", async () => {
      await withTempProject(
        makeProjectFiles(minimalValidConfig),
        async (tempDir) => {
          await run("backend-ui/2", tempDir, tempDir);

          const contents = await Promise.all(
            [APP_CONFIG_FILE, INSTALL_YAML_FILE].map((file) =>
              readFile(join(tempDir, file), "utf-8"),
            ),
          );

          for (const content of contents) {
            expect(content).toContain(EXTENSIBILITY_EXTENSION_POINT_ID);
          }

          expect(warnSpy).toHaveBeenCalledOnce();
          expect(warnSpy.mock.calls[0]?.[0]).toMatch(ENTRIES_ADDED_RE);
          expect(warnSpy.mock.calls[0]?.[0]).toContain(
            `${APP_CONFIG_FILE} and ${INSTALL_YAML_FILE}`,
          );
        },
      );
    });

    describe("aio-cli version in the entries-added warning", () => {
      async function runAddingEntries() {
        await withTempProject(makeProjectFiles(minimalValidConfig), (tempDir) =>
          run("backend-ui/2", tempDir, tempDir),
        );

        expect(warnSpy).toHaveBeenCalledOnce();
        return String(warnSpy.mock.calls[0]?.[0]);
      }

      test("names an old aio-cli and asks to update it", async () => {
        vi.stubEnv(
          "__OW_USER_AGENT",
          "aio-cli-plugin-app/@adobe/aio-cli/11.2.0 (darwin-arm64; node-v22.1.0; zsh)",
        );

        const message = await runAddingEntries();
        expect(message).toMatch(ENTRIES_ADDED_RE);
        expect(message).toContain("aio-cli 11.2.0 ignores");
        expect(message).toContain("Update @adobe/aio-cli to 12 or later");
      });

      test("says the version is unknown when the user agent is missing", async () => {
        vi.stubEnv("__OW_USER_AGENT", undefined);

        const message = await runAddingEntries();
        expect(message).toMatch(ENTRIES_ADDED_RE);
        expect(message).toContain("This aio-cli version ignores");
        expect(message).toContain("Update @adobe/aio-cli to 12 or later");
      });

      test("leaves the warning unchanged for a current aio-cli", async () => {
        vi.stubEnv(
          "__OW_USER_AGENT",
          "aio-cli-plugin-app/@adobe/aio-cli/12.0.0 (darwin-arm64; node-v22.1.0; zsh)",
        );

        const message = await runAddingEntries();
        expect(message).toMatch(ENTRIES_ADDED_RE);
        expect(message).not.toContain("aio-cli");
      });
    });

    test("names only install.yaml when only it lacked entries", async () => {
      await withTempProject(
        {
          ...makeProjectFiles(minimalValidConfig),
          ...makeAppConfigFile([EXTENSIBILITY_EXTENSION_POINT_ID]),
        },
        async (tempDir) => {
          await run("backend-ui/2", tempDir, tempDir);

          expect(warnSpy).toHaveBeenCalledOnce();
          expect(warnSpy.mock.calls[0]?.[0]).toMatch(ENTRIES_ADDED_RE);
          expect(warnSpy.mock.calls[0]?.[0]).not.toContain(APP_CONFIG_FILE);
        },
      );
    });

    test("does not warn about entries when both files already have them", async () => {
      await withTempProject(
        {
          ...makeProjectFiles(minimalValidConfig),
          ...makeAppConfigFile([EXTENSIBILITY_EXTENSION_POINT_ID]),
          [INSTALL_YAML_FILE]: `extensions:\n  - extensionPointId: ${EXTENSIBILITY_EXTENSION_POINT_ID}\n`,
        },
        async (tempDir) => {
          await run("backend-ui/2", tempDir, tempDir);

          expect(warnSpy).not.toHaveBeenCalledWith(
            expect.stringMatching(ENTRIES_ADDED_RE),
          );
        },
      );
    });

    test("makes aio reload the app config and fail on a failing pre-app-build hook", async () => {
      await withTempProject(
        {
          ...makeProjectFiles(minimalValidConfig),
          ".env": "EXISTING_VAR=existing\n",
        },
        async (tempDir) => {
          await run("backend-ui/2", tempDir, tempDir);

          expect(await readFile(join(tempDir, ".env"), "utf-8")).toBe(
            "EXISTING_VAR=existing\n\nAIO_FAIL_ON_HOOK_ERROR=pre-app-build\nAIO_RELOAD_CONFIG_ON_PRE_HOOKS=pre-app-build",
          );
        },
      );
    });

    describe("cleanup of a removed configuration/1", () => {
      /** Generates artifacts for a businessConfig while the config on disk no longer has it. */
      async function withRemovedBusinessConfig(
        callback: (tempDir: string) => Promise<void>,
      ) {
        await withTempProject(
          {
            ...makeProjectFiles(minimalValidConfig),
            ...makeTemplateFiles(),
          },
          async (tempDir) => {
            await generateActions(configWithBusinessConfig, tempDir, tempDir);
            await generateSchema(configWithBusinessConfig, tempDir);

            warnSpy.mockClear();
            await callback(tempDir);
          },
        );
      }

      function unrelatedWarnings() {
        return warnSpy.mock.calls.filter(
          ([message]) => !String(message).startsWith("Deprecated"),
        );
      }

      async function listedExtensionPoints(tempDir: string) {
        const [appConfig, installYaml] = await Promise.all([
          readFile(join(tempDir, APP_CONFIG_FILE), "utf-8"),
          readFile(join(tempDir, INSTALL_YAML_FILE), "utf-8"),
        ]);

        return {
          appConfig: Object.keys(parse(appConfig).extensions),
          install: parse(installYaml).extensions.map(
            (entry: { extensionPointId: string }) => entry.extensionPointId,
          ),
        };
      }

      test("extensibility/1 deletes the removed artifacts and entries without logging", async () => {
        await withRemovedBusinessConfig(async (tempDir) => {
          await run("extensibility/1", tempDir, tempDir);

          expect(
            existsSync(
              join(
                tempDir,
                getExtensionPointFolderPath(CONFIGURATION_EXTENSION_POINT_ID),
              ),
            ),
          ).toBe(false);
          expect(await listedExtensionPoints(tempDir)).toEqual({
            appConfig: [EXTENSIBILITY_EXTENSION_POINT_ID],
            install: [EXTENSIBILITY_EXTENSION_POINT_ID],
          });
          expect(unrelatedWarnings()).toHaveLength(0);
          expect(infoSpy).not.toHaveBeenCalledWith(
            expect.stringMatching(REMOVED_RE),
          );
        });
      });

      test("extensibility/1 keeps a modified ext.config.yaml and warns once", async () => {
        await withRemovedBusinessConfig(async (tempDir) => {
          const extConfigPath = join(
            tempDir,
            getExtConfigPath(CONFIGURATION_EXTENSION_POINT_ID),
          );

          await appendFile(extConfigPath, "\nmyCustomKey: true\n");
          await run("extensibility/1", tempDir, tempDir);

          expect(await readFile(extConfigPath, "utf-8")).toContain(
            "myCustomKey",
          );
          expect((await listedExtensionPoints(tempDir)).appConfig).toContain(
            CONFIGURATION_EXTENSION_POINT_ID,
          );
          expect(unrelatedWarnings()).toHaveLength(1);
          expect(unrelatedWarnings()[0]?.[0]).toMatch(KEPT_EXT_CONFIG_RE);
        });
      });

      test.each(["configuration/1", "backend-ui/2"] as const)(
        "%s does not run the cleanup",
        async (extension) => {
          await withRemovedBusinessConfig(async (tempDir) => {
            await run(extension, tempDir, tempDir);

            expect(
              existsSync(
                join(
                  tempDir,
                  getExtConfigPath(CONFIGURATION_EXTENSION_POINT_ID),
                ),
              ),
            ).toBe(true);
            expect(await listedExtensionPoints(tempDir)).toEqual({
              appConfig: [
                CONFIGURATION_EXTENSION_POINT_ID,
                EXTENSIBILITY_EXTENSION_POINT_ID,
              ],
              install: expect.arrayContaining([
                CONFIGURATION_EXTENSION_POINT_ID,
              ]),
            });
          });
        },
      );
    });

    test("throws for unsupported extension", async () => {
      await withTempProject(MINIMAL_PROJECT, async (tempDir) => {
        await expect(
          // @ts-expect-error Testing with invalid extension value
          run("unknown/1", tempDir),
        ).rejects.toThrow("Unsupported extension");
      });
    });
  });

  describe("exec", () => {
    const exitSpy = vi
      .spyOn(process, "exit")
      .mockImplementation(() => undefined as never);

    afterEach(() => {
      exitSpy.mockClear();
    });

    test("exits with 1 when EXTENSION env var is not set", async () => {
      await withTempProject(EMPTY_PROJECT, async () => {
        await exec();
        expect(exitSpy).toHaveBeenCalledWith(1);
      });
    });

    test("runs successfully for extensibility/1", async () => {
      vi.stubEnv("EXTENSION", "extensibility/1");
      await withTempProject(
        {
          ...MINIMAL_PROJECT,
          ...makeTemplateFiles(),
          ...makeExtConfigFile(EXTENSIBILITY_EXTENSION_POINT_ID, [
            "app-config",
          ]),
        },
        async () => {
          await exec();
          expect(exitSpy).not.toHaveBeenCalled();
        },
      );
    });

    test("runs successfully for configuration/1", async () => {
      vi.stubEnv("EXTENSION", "configuration/1");

      await withTempProject(
        {
          ...makeProjectFiles(configWithBusinessConfig),
          ...makeTemplateFiles(),
          ...makeExtConfigFile(CONFIGURATION_EXTENSION_POINT_ID, [
            "config",
            "scope-tree",
          ]),
        },
        async () => {
          await exec();
          expect(exitSpy).not.toHaveBeenCalled();
        },
      );
    });

    test("runs successfully for backend-ui/2", async () => {
      vi.stubEnv("EXTENSION", "backend-ui/2");

      await withTempProject(
        {
          ...makeBackendUiProjectFiles(configWithAdminUiSingleGrid),
          ...makeTemplateFiles(),
        },
        async () => {
          await exec();
          expect(exitSpy).not.toHaveBeenCalled();
        },
      );
    });

    test("does not exit when app.config.yaml was out of order and had to be rewritten", async () => {
      vi.stubEnv("EXTENSION", "backend-ui/2");

      await withTempProject(
        {
          ...makeBackendUiProjectFiles(configWithAdminUiSingleGrid),
          ...makeTemplateFiles(),
          ...OTHER_EXT_CONFIG_FILES,
          ...makeAppConfigFile([...ORDERED_EXTENSION_POINTS].reverse()),
          [INSTALL_YAML_FILE]: INSTALL_YAML_WITH_ALL_ENTRIES,
        },
        async () => {
          await exec();
          expect(exitSpy).not.toHaveBeenCalled();
          expect(warnSpy).toHaveBeenCalledOnce();
        },
      );
    });

    test("exits with 1 when config file is invalid", async () => {
      vi.stubEnv("EXTENSION", "extensibility/1");

      await withTempProject(INVALID_PROJECT, async () => {
        await exec();
        expect(exitSpy).toHaveBeenCalledWith(1);
      });
    });
  });
});
