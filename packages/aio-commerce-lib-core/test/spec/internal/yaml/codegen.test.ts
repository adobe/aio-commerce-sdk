/*
 * Copyright 2025 Adobe. All rights reserved.
 * This file is licensed to you under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software distributed under
 * the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR REPRESENTATIONS
 * OF ANY KIND, either express or implied. See the License for the specific language
 * governing permissions and limitations under the License.
 */

import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { withTempFiles } from "@aio-commerce-sdk/test-utils/filesystem";
import { describe, expect, test } from "vitest";
import { Document, parseDocument } from "yaml";

import { createOrUpdateExtConfig } from "#internal/yaml/codegen";

describe("createOrUpdateExtConfig", () => {
  test("should create a new ext.config.yaml file", async () => {
    await withTempFiles({}, async (tempDir) => {
      const configPath = join(tempDir, "ext.config.yaml");
      const config = {
        hooks: {
          "pre-app-build": "$packageExec generate-manifest",
        },
        operations: {
          workerProcess: [
            {
              impl: "my-action",
              type: "action" as const,
            },
          ],
        },
        runtimeManifest: {
          packages: {
            "my-package": {
              actions: {
                "my-action": {
                  function: "actions/my-action.js",
                  runtime: "nodejs:24",
                  web: "yes",
                },
              },
              license: "Apache-2.0",
            },
          },
        },
      };

      // Initialize document with empty object so it has contents
      const doc = await createOrUpdateExtConfig(
        configPath,
        config,
        new Document({}),
      );

      // Verify document structure
      expect(doc.has("hooks")).toBe(true);
      expect(doc.has("operations")).toBe(true);
      expect(doc.has("runtimeManifest")).toBe(true);

      // Verify file was written
      const fileContent = await readFile(configPath, "utf-8");
      expect(fileContent).toContain("hooks:");
      expect(fileContent).toContain("operations:");
      expect(fileContent).toContain("runtimeManifest:");
    });
  });

  test("should update existing ext.config.yaml file", async () => {
    const existingConfig = `
hooks:
  existing-hook: echo "existing"

operations:
  workerProcess: []

runtimeManifest:
  packages: {}
`;

    await withTempFiles(
      {
        "ext.config.yaml": existingConfig,
      },
      async (tempDir) => {
        const configPath = join(tempDir, "ext.config.yaml");
        const existingDoc = parseDocument(existingConfig);

        const config = {
          hooks: {
            "new-hook": "echo 'new'",
          },
          operations: {
            workerProcess: [],
          },
          runtimeManifest: {
            packages: {},
          },
        };

        await createOrUpdateExtConfig(configPath, config, existingDoc);

        // Verify both hooks exist
        const fileContent = await readFile(configPath, "utf-8");
        expect(fileContent).toContain("existing-hook");
        expect(fileContent).toContain("new-hook");
        expect(fileContent).not.toContain("workerProcess: []");
      },
    );
  });

  test("should handle empty config", async () => {
    await withTempFiles({}, async (tempDir) => {
      const configPath = join(tempDir, "ext.config.yaml");
      const config = {};

      // Initialize document with empty object
      const doc = await createOrUpdateExtConfig(
        configPath,
        config,
        new Document({}),
      );

      // Should have default empty hooks but no action manifest.
      expect(doc.has("hooks")).toBe(true);
      expect(doc.has("operations")).toBe(false);
      expect(doc.has("runtimeManifest")).toBe(false);
    });
  });

  test("should not create runtime manifest when packages are empty", async () => {
    await withTempFiles({}, async (tempDir) => {
      const configPath = join(tempDir, "ext.config.yaml");
      const config = {
        runtimeManifest: {
          packages: {},
        },
      };

      const doc = await createOrUpdateExtConfig(
        configPath,
        config,
        new Document({}),
      );
      const fileContent = await readFile(configPath, "utf-8");

      expect(doc.has("runtimeManifest")).toBe(false);
      expect(fileContent).not.toContain("runtimeManifest");
      expect(fileContent).not.toContain("packages: {}");
    });
  });

  test("should create document when none is provided", async () => {
    await withTempFiles({}, async (tempDir) => {
      const configPath = join(tempDir, "ext.config.yaml");
      const config = {
        hooks: {
          "test-hook": "echo test",
        },
      };

      // Don't pass a document - tests line 38 (doc ?? new Document({}))
      const doc = await createOrUpdateExtConfig(configPath, config);

      expect(doc).toBeInstanceOf(Document);
      expect(doc.has("hooks")).toBe(true);
      expect(doc.get("hooks")).toBeDefined();
    });
  });

  test("should handle config without operations.workerProcess", async () => {
    await withTempFiles({}, async (tempDir) => {
      const configPath = join(tempDir, "ext.config.yaml");
      const config = {
        operations: {
          // No workerProcess - tests line 114 (operations.workerProcess ?? [])
        },
      };

      const doc = await createOrUpdateExtConfig(
        configPath,
        config,
        new Document({}),
      );

      expect(doc.has("operations")).toBe(false);

      const fileContent = await readFile(configPath, "utf-8");
      expect(fileContent).not.toContain("workerProcess: []");
    });
  });

  test("should handle config without runtimeManifest.packages", async () => {
    await withTempFiles({}, async (tempDir) => {
      const configPath = join(tempDir, "ext.config.yaml");
      const config = {
        runtimeManifest: {
          // No packages should not create an action manifest.
        },
      };

      const doc = await createOrUpdateExtConfig(
        configPath,
        config,
        new Document({}),
      );

      const fileContent = await readFile(configPath, "utf-8");

      expect(doc.has("runtimeManifest")).toBe(false);
      expect(fileContent).not.toContain("runtimeManifest");
    });
  });

  test("should build runtime manifest with packages and actions", async () => {
    await withTempFiles({}, async (tempDir) => {
      const configPath = join(tempDir, "ext.config.yaml");
      const config = {
        runtimeManifest: {
          packages: {
            "test-package": {
              actions: {
                "test-action": {
                  function: "actions/test.js",
                  runtime: "nodejs:20",
                  web: "yes",
                },
              },
              license: "MIT",
            },
          },
        },
      };

      const doc = await createOrUpdateExtConfig(
        configPath,
        config,
        new Document({}),
      );

      expect(doc.has("runtimeManifest")).toBe(true);
      expect(
        doc.getIn(["runtimeManifest", "packages", "test-package"]),
      ).toBeDefined();
      expect(
        doc.getIn([
          "runtimeManifest",
          "packages",
          "test-package",
          "actions",
          "test-action",
        ]),
      ).toBeDefined();
    });
  });

  test("writes package inputs without injecting them into actions", async () => {
    await withTempFiles({}, async (tempDir) => {
      const configPath = join(tempDir, "ext.config.yaml");
      const config = {
        runtimeManifest: {
          packages: {
            "app-management": {
              actions: {
                "app-config": { function: "actions/app-config.js" },
                installation: {
                  function: "actions/installation.js",
                  inputs: { ENCRYPTION_KEY: "$ENCRYPTION_KEY" },
                },
              },
              inputs: { LOG_LEVEL: "$LOG_LEVEL" },
            },
          },
        },
      };

      const doc = await createOrUpdateExtConfig(configPath, config);
      const pkg = doc.toJS().runtimeManifest.packages["app-management"];

      expect(pkg.inputs).toEqual({ LOG_LEVEL: "$LOG_LEVEL" });
      expect(pkg.actions["app-config"]).not.toHaveProperty("inputs");
      expect(pkg.actions.installation.inputs).toEqual({
        ENCRYPTION_KEY: "$ENCRYPTION_KEY",
      });
    });
  });

  test("preserves existing package and action inputs across regeneration", async () => {
    const existingConfig = `
runtimeManifest:
  packages:
    app-management:
      inputs:
        PACKAGE_KEY: $PACKAGE_KEY
      actions:
        app-config:
          inputs:
            LOG_LEVEL: $LOG_LEVEL
            ACTION_KEY: $ACTION_KEY
        association:
          inputs:
            LOG_LEVEL: $LOG_LEVEL
        installation:
          inputs:
            LOG_LEVEL: custom-level
`;

    await withTempFiles(
      { "ext.config.yaml": existingConfig },
      async (tempDir) => {
        const configPath = join(tempDir, "ext.config.yaml");
        const config = {
          runtimeManifest: {
            packages: {
              "app-management": {
                actions: {
                  "app-config": { function: "actions/app-config.js" },
                  association: { function: "actions/association.js" },
                  installation: { function: "actions/installation.js" },
                },
                inputs: { LOG_LEVEL: "$LOG_LEVEL" },
              },
            },
          },
        };

        const doc = await createOrUpdateExtConfig(
          configPath,
          config,
          parseDocument(existingConfig),
        );
        const pkg = doc.toJS().runtimeManifest.packages["app-management"];

        expect(pkg.inputs).toEqual({
          LOG_LEVEL: "$LOG_LEVEL",
          PACKAGE_KEY: "$PACKAGE_KEY",
        });
        expect(pkg.actions["app-config"].inputs).toEqual({
          ACTION_KEY: "$ACTION_KEY",
          LOG_LEVEL: "$LOG_LEVEL",
        });
        expect(pkg.actions.association.inputs).toEqual({
          LOG_LEVEL: "$LOG_LEVEL",
        });
        expect(pkg.actions.installation.inputs).toEqual({
          LOG_LEVEL: "custom-level",
        });

        const firstGeneration = doc.toJS();
        const regenerated = await createOrUpdateExtConfig(
          configPath,
          config,
          doc,
        );
        expect(regenerated.toJS()).toEqual(firstGeneration);
      },
    );
  });

  test("should use default license if not provided", async () => {
    await withTempFiles({}, async (tempDir) => {
      const configPath = join(tempDir, "ext.config.yaml");
      const config = {
        runtimeManifest: {
          packages: {
            "test-package": {
              actions: {
                "test-action": {
                  function: "actions/test.js",
                },
              },
            },
          },
        },
      };

      const doc = await createOrUpdateExtConfig(
        configPath,
        config,
        new Document({}),
      );

      const license = doc.getIn([
        "runtimeManifest",
        "packages",
        "test-package",
        "license",
      ]);
      expect(license).toBe("Apache-2.0");
    });
  });

  test("should handle action with includes", async () => {
    await withTempFiles({}, async (tempDir) => {
      const configPath = join(tempDir, "ext.config.yaml");
      const config = {
        runtimeManifest: {
          packages: {
            "test-package": {
              actions: {
                "test-action": {
                  function: "actions/test.js",
                  include: [
                    ["config.json", "config.json"] as [string, string],
                    ["data.txt", "data.txt"] as [string, string],
                  ],
                },
              },
            },
          },
        },
      };

      const doc = await createOrUpdateExtConfig(
        configPath,
        config,
        new Document({}),
      );

      const action = doc.getIn([
        "runtimeManifest",
        "packages",
        "test-package",
        "actions",
        "test-action",
      ]);
      expect(action).toBeDefined();
    });
  });

  test("should not duplicate existing operations", async () => {
    const existingConfig = `
operations:
  workerProcess:
    - type: action
      impl: existing-action
`;

    await withTempFiles(
      {
        "ext.config.yaml": existingConfig,
      },
      async (tempDir) => {
        const configPath = join(tempDir, "ext.config.yaml");
        const existingDoc = parseDocument(existingConfig);

        const config = {
          operations: {
            workerProcess: [
              {
                impl: "existing-action",
                type: "action" as const,
              },
              {
                impl: "new-action",
                type: "action" as const,
              },
            ],
          },
        };

        await createOrUpdateExtConfig(configPath, config, existingDoc);

        const fileContent = await readFile(configPath, "utf-8");
        const doc = parseDocument(fileContent);

        const ops = doc.toJSON().operations.workerProcess;
        // Should have 2 operations: existing one + new one
        expect(ops).toHaveLength(2);
        expect(ops[0].impl).toBe("existing-action");
        expect(ops[1].impl).toBe("new-action");
      },
    );
  });

  test("should throw error when hook value ends with .js", async () => {
    const existingConfig = `
hooks:
  pre-app-build: scripts/build.js
`;

    await withTempFiles(
      {
        "ext.config.yaml": existingConfig,
      },
      async (tempDir) => {
        const configPath = join(tempDir, "ext.config.yaml");
        const existingDoc = parseDocument(existingConfig);

        const config = {
          hooks: {
            "pre-app-build": "echo 'test'",
          },
        };

        await expect(
          createOrUpdateExtConfig(configPath, config, existingDoc),
        ).rejects.toThrow(
          'Conflicting hook definition found. The "pre-app-build" hook needs to be a command, not a script.',
        );
      },
    );
  });

  test("should throw error when hook value ends with .ts", async () => {
    const existingConfig = `
hooks:
  pre-app-build: scripts/build.ts
`;

    await withTempFiles(
      {
        "ext.config.yaml": existingConfig,
      },
      async (tempDir) => {
        const configPath = join(tempDir, "ext.config.yaml");
        const existingDoc = parseDocument(existingConfig);

        const config = {
          hooks: {
            "pre-app-build": "echo 'test'",
          },
        };

        await expect(
          createOrUpdateExtConfig(configPath, config, existingDoc),
        ).rejects.toThrow(
          'Conflicting hook definition found. The "pre-app-build" hook needs to be a command, not a script.',
        );
      },
    );
  });

  test("should chain hooks when previous value exists", async () => {
    const existingConfig = `
hooks:
  pre-app-build: echo 'existing'
`;

    await withTempFiles(
      {
        "ext.config.yaml": existingConfig,
      },
      async (tempDir) => {
        const configPath = join(tempDir, "ext.config.yaml");
        const existingDoc = parseDocument(existingConfig);

        const config = {
          hooks: {
            "pre-app-build": "echo 'new'",
          },
        };

        await createOrUpdateExtConfig(configPath, config, existingDoc);

        const fileContent = await readFile(configPath, "utf-8");
        const doc = parseDocument(fileContent);

        const hookValue = doc.getIn(["hooks", "pre-app-build"]);
        // Should chain the commands with &&
        expect(hookValue).toContain("echo 'existing'");
        expect(hookValue).toContain("echo 'new'");
        expect(hookValue).toContain("&&");
      },
    );
  });

  test("should handle empty previous hook value", async () => {
    const existingConfig = `
hooks:
  pre-app-build: ""
`;

    await withTempFiles(
      {
        "ext.config.yaml": existingConfig,
      },
      async (tempDir) => {
        const configPath = join(tempDir, "ext.config.yaml");
        const existingDoc = parseDocument(existingConfig);

        const config = {
          hooks: {
            "pre-app-build": "echo 'new'",
          },
        };

        await createOrUpdateExtConfig(configPath, config, existingDoc);

        const fileContent = await readFile(configPath, "utf-8");
        const doc = parseDocument(fileContent);

        const hookValue = doc.getIn(["hooks", "pre-app-build"]);
        // Should just use the new value (not chain with empty)
        expect(hookValue).toBe("echo 'new'");
      },
    );
  });

  test("should not chain when command already included in empty hook", async () => {
    const existingConfig = `
hooks:
  pre-app-build: ""
`;

    await withTempFiles(
      {
        "ext.config.yaml": existingConfig,
      },
      async (tempDir) => {
        const configPath = join(tempDir, "ext.config.yaml");
        const existingDoc = parseDocument(existingConfig);

        const config = {
          hooks: {
            "pre-app-build": "echo 'test'",
          },
        };

        // First call
        await createOrUpdateExtConfig(configPath, config, existingDoc);

        // Read the updated doc
        const fileContent = await readFile(configPath, "utf-8");
        const updatedDoc = parseDocument(fileContent);

        // Second call with same command - tests line 201
        const config2 = {
          hooks: {
            "pre-app-build": "echo 'test'",
          },
        };

        await createOrUpdateExtConfig(configPath, config2, updatedDoc);

        const finalContent = await readFile(configPath, "utf-8");
        const finalDoc = parseDocument(finalContent);

        const hookValue = finalDoc.getIn(["hooks", "pre-app-build"]);
        // Should not duplicate the command
        expect(hookValue).toBe("echo 'test'");
      },
    );
  });

  describe("operations.view", () => {
    test("seeds operations.view entries when the list is absent", async () => {
      await withTempFiles({}, async (tempDir) => {
        const configPath = join(tempDir, "ext.config.yaml");
        const config = {
          operations: {
            view: [{ impl: "index.html", type: "web" as const }],
            workerProcess: [],
          },
        };

        await createOrUpdateExtConfig(configPath, config, new Document({}));
        const fileContent = await readFile(configPath, "utf-8");

        expect(fileContent).toContain("view:");
        expect(fileContent).toContain("type: web");
        expect(fileContent).toContain("impl: index.html");
        expect(fileContent).not.toContain("workerProcess: []");
      });
    });

    test("preserves existing operations.view entries", async () => {
      const existingConfig = `
operations:
  view:
    - type: web
      impl: custom.html
`;
      await withTempFiles(
        { "ext.config.yaml": existingConfig },
        async (tempDir) => {
          const configPath = join(tempDir, "ext.config.yaml");
          const existingDoc = parseDocument(existingConfig);
          const config = {
            operations: {
              view: [{ impl: "index.html", type: "web" as const }],
              workerProcess: [],
            },
          };

          await createOrUpdateExtConfig(configPath, config, existingDoc);
          const fileContent = await readFile(configPath, "utf-8");

          expect(fileContent).toContain("impl: custom.html");
          expect(fileContent).not.toContain("impl: index.html");
        },
      );
    });
  });

  describe("preserves custom action inputs", () => {
    test("preserves developer-added inputs when regenerating runtime manifest", async () => {
      const existingConfig = `
runtimeManifest:
  packages:
    test-package:
      license: Apache-2.0
      actions:
        test-action:
          function: old/actions/test.js
          web: yes
          runtime: nodejs:24
          inputs:
            LOG_LEVEL: custom-log-level
            AIO_COMMERCE_CONFIG_ENCRYPTION_KEY: custom-key
            PAYMENT_API_KEY: $PAYMENT_API_KEY
`;

      await withTempFiles(
        { "ext.config.yaml": existingConfig },
        async (tempDir) => {
          const configPath = join(tempDir, "ext.config.yaml");
          const existingDoc = parseDocument(existingConfig);
          const config = {
            runtimeManifest: {
              packages: {
                "test-package": {
                  actions: {
                    "test-action": {
                      function: "actions/test.js",
                      inputs: {
                        AIO_COMMERCE_CONFIG_ENCRYPTION_KEY:
                          "$AIO_COMMERCE_CONFIG_ENCRYPTION_KEY",
                      },
                    },
                  },
                },
              },
            },
          };

          await createOrUpdateExtConfig(configPath, config, existingDoc);
          const fileContent = await readFile(configPath, "utf-8");

          expect(fileContent).toContain("PAYMENT_API_KEY: $PAYMENT_API_KEY");
          expect(fileContent).toContain("LOG_LEVEL: custom-log-level");
          expect(fileContent).toContain(
            "AIO_COMMERCE_CONFIG_ENCRYPTION_KEY: $AIO_COMMERCE_CONFIG_ENCRYPTION_KEY",
          );
          expect(fileContent).not.toContain("custom-key");
        },
      );
    });
  });

  describe("preserves the runtime field", () => {
    test("keeps a developer-set runtime when regenerating", async () => {
      const existingConfig = `
runtimeManifest:
  packages:
    test-package:
      license: Apache-2.0
      actions:
        test-action:
          function: old/actions/test.js
          web: yes
          runtime: nodejs:24
`;

      await withTempFiles(
        { "ext.config.yaml": existingConfig },
        async (tempDir) => {
          const configPath = join(tempDir, "ext.config.yaml");
          const existingDoc = parseDocument(existingConfig);
          const config = {
            runtimeManifest: {
              packages: {
                "test-package": {
                  actions: {
                    "test-action": {
                      function: "actions/test.js",
                      runtime: "nodejs:26",
                    },
                  },
                },
              },
            },
          };

          await createOrUpdateExtConfig(configPath, config, existingDoc);
          const fileContent = await readFile(configPath, "utf-8");

          expect(fileContent).toContain("runtime: nodejs:24");
          expect(fileContent).not.toContain("runtime: nodejs:26");
        },
      );
    });

    test("uses the action's runtime when there is no existing manifest", async () => {
      await withTempFiles({}, async (tempDir) => {
        const configPath = join(tempDir, "ext.config.yaml");
        const config = {
          runtimeManifest: {
            packages: {
              "test-package": {
                actions: {
                  "test-action": {
                    function: "actions/test.js",
                    runtime: "nodejs:24",
                  },
                },
              },
            },
          },
        };

        await createOrUpdateExtConfig(configPath, config);
        const fileContent = await readFile(configPath, "utf-8");

        expect(fileContent).toContain("runtime: nodejs:24");
      });
    });

    test("falls back to nodejs:26 when neither existing nor action runtime is set", async () => {
      await withTempFiles({}, async (tempDir) => {
        const configPath = join(tempDir, "ext.config.yaml");
        const config = {
          runtimeManifest: {
            packages: {
              "test-package": {
                actions: {
                  "test-action": {
                    function: "actions/test.js",
                  },
                },
              },
            },
          },
        };

        await createOrUpdateExtConfig(configPath, config);
        const fileContent = await readFile(configPath, "utf-8");

        expect(fileContent).toContain("runtime: nodejs:26");
      });
    });
  });

  describe("web", () => {
    test("writes top-level web when missing", async () => {
      await withTempFiles({}, async (tempDir) => {
        const configPath = join(tempDir, "ext.config.yaml");
        const config = {
          web: "web-src",
        };

        await createOrUpdateExtConfig(configPath, config, new Document({}));
        const fileContent = await readFile(configPath, "utf-8");

        expect(fileContent).toContain("web: web-src");
      });
    });

    test("does not write runtime manifest for web-only extensions", async () => {
      await withTempFiles({}, async (tempDir) => {
        const configPath = join(tempDir, "ext.config.yaml");
        const config = {
          operations: {
            view: [{ impl: "index.html", type: "web" as const }],
          },
          web: "web-src",
        };

        await createOrUpdateExtConfig(configPath, config, new Document({}));
        const fileContent = await readFile(configPath, "utf-8");

        expect(fileContent).toContain("web: web-src");
        expect(fileContent).toContain("view:");
        expect(fileContent).not.toContain("runtimeManifest");
        expect(fileContent).not.toContain("packages: {}");
      });
    });

    test("preserves an existing web value", async () => {
      const existingConfig = "web: custom-web\n";
      await withTempFiles(
        { "ext.config.yaml": existingConfig },
        async (tempDir) => {
          const configPath = join(tempDir, "ext.config.yaml");
          const existingDoc = parseDocument(existingConfig);
          const config = {
            web: "web-src",
          };

          await createOrUpdateExtConfig(configPath, config, existingDoc);
          const fileContent = await readFile(configPath, "utf-8");

          expect(fileContent).toContain("web: custom-web");
          expect(fileContent).not.toContain("web: web-src");
        },
      );
    });
  });
});
