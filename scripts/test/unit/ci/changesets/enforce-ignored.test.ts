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

import enforceIgnored from "#ci/changesets/enforce-ignored";
import { asCore, createCoreMock } from "#test/fixtures/release";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

const WORKSPACE = {
  "package.json": JSON.stringify({ name: "@fx/root", private: true }),
  "packages-private/runtime-utils/package.json": JSON.stringify({
    name: "@fx/runtime-utils",
    private: true,
    version: "0.0.0",
  }),
  "packages/core/package.json": JSON.stringify({
    name: "@fx/core",
    version: "1.0.0",
  }),
  "pnpm-workspace.yaml": [
    "packages:",
    "  - packages/*",
    "  - packages-internal/*",
    "  - packages-private/*",
  ].join("\n"),
};

const PUBLISHED_CHANGESET = [
  "---",
  '"@fx/core": minor',
  "---",
  "",
  "A change.",
].join("\n");

const IGNORED_CHANGESET = [
  "---",
  '"@fx/runtime-utils": patch',
  "---",
  "",
  "A change.",
].join("\n");

const MIXED_CHANGESET = [
  "---",
  '"@fx/core": patch',
  '"@fx/runtime-utils": patch',
  "---",
  "",
  "A change.",
].join("\n");

async function runCheck({
  changesets = {},
  files = {},
  ignore = ["@fx/runtime-utils"],
}: {
  changesets?: Record<string, string>;
  files?: Record<string, string>;
  ignore?: string[];
}) {
  const core = createCoreMock();
  const changesetFiles = Object.fromEntries(
    Object.entries(changesets).map(([id, content]) => [
      `.changeset/${id}.md`,
      content,
    ]),
  );

  await withTempFiles(
    {
      ...WORKSPACE,
      ".changeset/config.json": JSON.stringify({ ignore }),
      ...changesetFiles,
      ...files,
    },
    async (tempDir) => {
      vi.stubEnv("GITHUB_WORKSPACE", tempDir);
      await enforceIgnored(asCore(core));
    },
  );

  return core;
}

describe("changesets/enforce-ignored.ts", () => {
  test("passes when every changeset names published packages", async () => {
    const core = await runCheck({
      changesets: { "published-change": PUBLISHED_CHANGESET },
    });

    expect(core.setFailed).not.toHaveBeenCalled();
  });

  test("fails on a changeset that names only ignored packages", async () => {
    const core = await runCheck({
      changesets: {
        "ignored-change": IGNORED_CHANGESET,
        "published-change": PUBLISHED_CHANGESET,
      },
    });

    expect(core.setFailed).toHaveBeenCalledOnce();
    expect(core.setFailed).toHaveBeenCalledWith(
      expect.stringContaining("ignored-change: @fx/runtime-utils"),
    );
    expect(core.setFailed).not.toHaveBeenCalledWith(
      expect.stringContaining("published-change"),
    );
  });

  test("fails on a changeset that mixes ignored and published packages", async () => {
    const core = await runCheck({
      changesets: { "mixed-change": MIXED_CHANGESET },
    });

    expect(core.setFailed).toHaveBeenCalledWith(
      expect.stringContaining("mixed-change: @fx/runtime-utils"),
    );
  });

  test("fails when a package in packages-private is not ignored", async () => {
    const core = await runCheck({ ignore: [] });

    expect(core.setFailed).toHaveBeenCalledOnce();
    expect(core.setFailed).toHaveBeenCalledWith(
      expect.stringContaining("@fx/runtime-utils"),
    );
  });

  test("fails when a package in packages-internal is not ignored", async () => {
    const core = await runCheck({
      files: {
        "packages-internal/cams-client/package.json": JSON.stringify({
          name: "@fx/cams-client",
          private: true,
          version: "0.0.0",
        }),
      },
    });

    expect(core.setFailed).toHaveBeenCalledOnce();
    expect(core.setFailed).toHaveBeenCalledWith(
      expect.stringContaining("@fx/cams-client"),
    );
  });

  test("fails when an ignored package has a version other than 0.0.0", async () => {
    const core = await runCheck({
      files: {
        "packages-private/runtime-utils/package.json": JSON.stringify({
          name: "@fx/runtime-utils",
          private: true,
          version: "1.0.0",
        }),
      },
    });

    expect(core.setFailed).toHaveBeenCalledOnce();
    expect(core.setFailed).toHaveBeenCalledWith(
      expect.stringContaining("@fx/runtime-utils: 1.0.0"),
    );
  });

  test("matches ignore entries as globs", async () => {
    const core = await runCheck({
      changesets: { "ignored-change": IGNORED_CHANGESET },
      ignore: ["@fx/runtime-*"],
    });

    expect(core.setFailed).toHaveBeenCalledOnce();
    expect(core.setFailed).toHaveBeenCalledWith(
      expect.stringContaining("ignored-change: @fx/runtime-utils"),
    );
  });
});
