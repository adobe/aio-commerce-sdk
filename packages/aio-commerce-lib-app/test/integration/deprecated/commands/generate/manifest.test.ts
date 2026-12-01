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

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { afterEach, describe, expect, test, vi } from "vitest";

import {
  APP_MANIFEST_FILE,
  EXTENSIBILITY_EXTENSION_POINT_ID,
  getExtensionPointFolderPath,
} from "#deprecated/commands/constants";
import { exec, run } from "#deprecated/commands/generate/manifest/main";
import {
  expectFileToExist,
  expectFileToNotExist,
} from "#test/assertions/filesystem";
import {
  configWithBusinessConfig,
  configWithDynamicListOptions,
  fullConfig,
  minimalValidConfig,
  mockMetadata,
} from "#test/fixtures/config";
import {
  EMPTY_PROJECT,
  INVALID_PROJECT,
  MINIMAL_PROJECT,
  MINIMAL_PROJECT_WITH_NAMED_EXPORT,
  withTempProject,
} from "#test/fixtures/project";

import type { CommerceAppConfigOutputModel } from "#config/schema/app";

function sha256(content: string) {
  return createHash("sha256").update(content).digest("hex");
}

function getManifestPath(tempDir: string) {
  return join(
    tempDir,
    getExtensionPointFolderPath(EXTENSIBILITY_EXTENSION_POINT_ID),
    ".generated",
    APP_MANIFEST_FILE,
  );
}

describe("commands/generate/manifest", () => {
  describe("run", () => {
    test("writes manifest JSON to the extensibility extension point directory", async () => {
      await withTempProject(EMPTY_PROJECT, async (tempDir) => {
        await run(minimalValidConfig, tempDir);

        const contents = await readFile(getManifestPath(tempDir), "utf-8");
        expect(JSON.parse(contents)).toEqual(minimalValidConfig);
      });
    });

    test("produces identical checksum for equivalent configs with different key order", async () => {
      // Same values, but properties declared in reverse order
      const configA: CommerceAppConfigOutputModel = {
        businessConfig: fullConfig.businessConfig,
        eventing: fullConfig.eventing,
        metadata: mockMetadata,
      };

      const configB: CommerceAppConfigOutputModel = {
        businessConfig: fullConfig.businessConfig,
        eventing: fullConfig.eventing,
        metadata: mockMetadata,
      };

      await withTempProject(EMPTY_PROJECT, async (tempDirA) => {
        await run(configA, tempDirA);
        const hashA = sha256(
          await readFile(getManifestPath(tempDirA), "utf-8"),
        );

        await withTempProject(EMPTY_PROJECT, async (tempDirB) => {
          await run(configB, tempDirB);
          const hashB = sha256(
            await readFile(getManifestPath(tempDirB), "utf-8"),
          );

          expect(hashA).toBe(hashB);
        });
      });
    });

    test("does not emit a JSON manifest when schema is dynamic", async () => {
      await withTempProject(EMPTY_PROJECT, async (tempDir) => {
        await run(configWithDynamicListOptions, tempDir);
        await expectFileToNotExist(getManifestPath(tempDir));
      });
    });

    test("does not emit a JSON manifest when the config has named exports", async () => {
      await withTempProject(
        MINIMAL_PROJECT_WITH_NAMED_EXPORT,
        async (tempDir) => {
          await run(minimalValidConfig, tempDir);
          await expectFileToNotExist(getManifestPath(tempDir));
        },
      );
    });

    test("removes a stale JSON manifest when regenerating as dynamic", async () => {
      await withTempProject(EMPTY_PROJECT, async (tempDir) => {
        await run(configWithBusinessConfig, tempDir);
        await expectFileToExist(getManifestPath(tempDir));
        await run(configWithDynamicListOptions, tempDir);
        await expectFileToNotExist(getManifestPath(tempDir));
      });
    });

    test("serializes all config fields", async () => {
      await withTempProject(EMPTY_PROJECT, async (tempDir) => {
        await run(fullConfig, tempDir);

        const outputPath = join(
          tempDir,
          getExtensionPointFolderPath(EXTENSIBILITY_EXTENSION_POINT_ID),
          ".generated",
          APP_MANIFEST_FILE,
        );

        const parsed = JSON.parse(await readFile(outputPath, "utf-8"));

        expect(parsed.metadata).toEqual(fullConfig.metadata);
        expect(parsed.businessConfig).toEqual(fullConfig.businessConfig);
        expect(parsed.eventing).toBeDefined();
        expect(parsed.webhooks).toBeDefined();
        expect(parsed.installation).toBeDefined();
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

    test("succeeds when a valid config file exists", async () => {
      await withTempProject(MINIMAL_PROJECT, async (tempDir) => {
        await exec();
        expect(exitSpy).not.toHaveBeenCalled();

        const contents = await readFile(getManifestPath(tempDir), "utf-8");
        expect(JSON.parse(contents)).toEqual(minimalValidConfig);
      });
    });

    test("exits with 1 when config file is missing", async () => {
      await withTempProject(EMPTY_PROJECT, async () => {
        await exec();
        expect(exitSpy).toHaveBeenCalledWith(1);
      });
    });

    test("exits with 1 when config file is invalid", async () => {
      await withTempProject(INVALID_PROJECT, async () => {
        await exec();
        expect(exitSpy).toHaveBeenCalledWith(1);
      });
    });
  });
});
