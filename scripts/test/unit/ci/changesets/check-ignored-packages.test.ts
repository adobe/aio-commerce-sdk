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

import { withTempFiles } from "@aio-commerce-sdk/test-utils/filesystem";
import { afterEach, describe, expect, test, vi } from "vitest";

import checkIgnoredPackages from "#ci/changesets/check-ignored-packages";
import { asCore, createCoreMock } from "#test/fixtures/release";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

const CONFIG = JSON.stringify({
  ignore: ["@aio-commerce-sdk/runtime-utils"],
});

const PUBLISHED_CHANGESET = [
  "---",
  '"@adobe/aio-commerce-lib-core": minor',
  "---",
  "",
  "A change.",
].join("\n");

const IGNORED_CHANGESET = [
  "---",
  '"@aio-commerce-sdk/runtime-utils": patch',
  "---",
  "",
  "A change.",
].join("\n");

const MIXED_CHANGESET = [
  "---",
  '"@adobe/aio-commerce-lib-app": patch',
  '"@aio-commerce-sdk/runtime-utils": patch',
  "---",
  "",
  "A change.",
].join("\n");

async function runCheck(changesets: Record<string, string>) {
  const core = createCoreMock();
  const files = Object.fromEntries(
    Object.entries(changesets).map(([id, content]) => [
      `.changeset/${id}.md`,
      content,
    ]),
  );

  await withTempFiles(
    { ".changeset/config.json": CONFIG, ...files },
    async (tempDir) => {
      vi.stubEnv("GITHUB_WORKSPACE", tempDir);
      await checkIgnoredPackages(asCore(core));
    },
  );

  return core;
}

describe("changesets/check-ignored-packages.ts", () => {
  test("passes when every changeset names published packages", async () => {
    const core = await runCheck({ "published-change": PUBLISHED_CHANGESET });
    expect(core.setFailed).not.toHaveBeenCalled();
  });

  test("fails on a changeset that names only ignored packages", async () => {
    const core = await runCheck({
      "ignored-change": IGNORED_CHANGESET,
      "published-change": PUBLISHED_CHANGESET,
    });

    expect(core.setFailed).toHaveBeenCalledOnce();
    expect(core.setFailed).toHaveBeenCalledWith(
      expect.stringContaining(
        "ignored-change: @aio-commerce-sdk/runtime-utils",
      ),
    );
    expect(core.setFailed).not.toHaveBeenCalledWith(
      expect.stringContaining("published-change"),
    );
  });

  test("fails on a changeset that mixes ignored and published packages", async () => {
    const core = await runCheck({ "mixed-change": MIXED_CHANGESET });

    expect(core.setFailed).toHaveBeenCalledWith(
      expect.stringContaining("mixed-change: @aio-commerce-sdk/runtime-utils"),
    );
  });
});
