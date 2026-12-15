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
import { join } from "node:path";

// @ts-expect-error - The library doesn't export types.
import config from "@adobe/aio-lib-core-config";
import aioIms from "@adobe/aio-lib-ims";
import { withTempFiles } from "@aio-commerce-sdk/test-utils/filesystem";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { setEnvVars, setNodeEnv, syncImsCredentials } from "#env";

// Mock the external dependencies
vi.mock("@adobe/aio-lib-core-config", () => ({
  default: {
    get: vi.fn(),
  },
}));

vi.mock("@adobe/aio-lib-ims", () => ({
  default: {
    context: {
      get: vi.fn(),
    },
  },
}));

const { context } = aioIms;

describe("syncImsCredentials", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("should do nothing when .env file does not exist", async () => {
    vi.mocked(config.get).mockReturnValue([
      { integration_type: "oauth_server_to_server", name: "my-s2s-context" },
    ]);
    vi.mocked(context.get).mockResolvedValue({
      data: { client_id: "test-client-id" },
      name: "my-s2s-context",
    });

    await withTempFiles({ "package.json": "{}" }, async (tempDir) => {
      const result = await syncImsCredentials(tempDir);
      expect(result).toEqual({ ok: false, reason: "missing-env" });
      expect(existsSync(join(tempDir, ".env"))).toBe(false);
    });
  });

  test("should do nothing when no IMS context is found", async () => {
    vi.mocked(config.get).mockReturnValue([]);
    await withTempFiles(
      {
        ".env": "SOME_VAR=value\n",
        "package.json": "{}",
      },
      async (tempDir) => {
        const result = await syncImsCredentials(tempDir);

        expect(result).toEqual({ ok: false, reason: "no-ims-context" });
        const envContent = readFileSync(join(tempDir, ".env"), "utf8");
        expect(envContent).toBe("SOME_VAR=value\n");
      },
    );
  });

  test("should do nothing when no oauth_server_to_server credential is found", async () => {
    vi.mocked(config.get).mockReturnValue([
      { integration_type: "jwt", name: "jwt-context" },
    ]);

    await withTempFiles(
      {
        ".env": "SOME_VAR=value\n",
        "package.json": "{}",
      },
      async (tempDir) => {
        const result = await syncImsCredentials(tempDir);

        expect(result).toEqual({ ok: false, reason: "no-ims-context" });
        const envContent = readFileSync(join(tempDir, ".env"), "utf8");
        expect(envContent).toBe("SOME_VAR=value\n");
      },
    );
  });

  test("should sync IMS credentials to .env file when they are not already present", async () => {
    vi.mocked(config.get).mockReturnValue([
      { integration_type: "oauth_server_to_server", name: "my-s2s-context" },
    ]);

    vi.mocked(context.get).mockResolvedValue({
      data: {
        client_id: "test-client-id",
        client_secrets: "test-secret",
        ims_org_id: "test-org-id",
      },
      name: "my-s2s-context",
    });

    await withTempFiles(
      {
        ".env": "EXISTING_VAR=existing\n",
        "package.json": "{}",
      },
      async (tempDir) => {
        await syncImsCredentials(tempDir);

        const envContent = readFileSync(join(tempDir, ".env"), "utf8");
        expect(envContent).toContain("EXISTING_VAR=existing");
        expect(envContent).toContain(
          "AIO_COMMERCE_AUTH_IMS_CLIENT_ID=test-client-id",
        );
        expect(envContent).toContain(
          "AIO_COMMERCE_AUTH_IMS_CLIENT_SECRETS=test-secret",
        );
        expect(envContent).toContain(
          "AIO_COMMERCE_AUTH_IMS_ORG_ID=test-org-id",
        );
      },
    );
  });

  test("should update existing IMS credentials when values differ", async () => {
    vi.mocked(config.get).mockReturnValue([
      { integration_type: "oauth_server_to_server", name: "my-s2s-context" },
    ]);

    vi.mocked(context.get).mockResolvedValue({
      data: {
        client_id: "new-client-id",
      },
      name: "my-s2s-context",
    });

    await withTempFiles(
      {
        ".env": "AIO_COMMERCE_AUTH_IMS_CLIENT_ID=old-client-id\n",
        "package.json": "{}",
      },
      async (tempDir) => {
        await syncImsCredentials(tempDir);

        const envContent = readFileSync(join(tempDir, ".env"), "utf8");
        expect(envContent).toContain(
          "AIO_COMMERCE_AUTH_IMS_CLIENT_ID=new-client-id",
        );
        expect(envContent).not.toContain("old-client-id");
      },
    );
  });

  test("should not update IMS credentials when values are the same", async () => {
    vi.mocked(config.get).mockReturnValue([
      { integration_type: "oauth_server_to_server", name: "my-s2s-context" },
    ]);

    vi.mocked(context.get).mockResolvedValue({
      data: {
        client_id: "same-client-id",
      },
      name: "my-s2s-context",
    });

    const originalEnv = "AIO_COMMERCE_AUTH_IMS_CLIENT_ID=same-client-id\n";
    await withTempFiles(
      {
        ".env": originalEnv,
        "package.json": "{}",
      },
      async (tempDir) => {
        await syncImsCredentials(tempDir);

        const envContent = readFileSync(join(tempDir, ".env"), "utf8");
        // Content should be identical (no unnecessary writes)
        expect(envContent).toBe(originalEnv);
      },
    );
  });

  test("should skip keys that are not in IMS_KEYS mapping", async () => {
    vi.mocked(config.get).mockReturnValue([
      { integration_type: "oauth_server_to_server", name: "my-s2s-context" },
    ]);

    vi.mocked(context.get).mockResolvedValue({
      data: {
        another_unknown: "also-ignored",
        client_id: "test-client-id",
        unknown_key: "should-be-ignored",
      },
      name: "my-s2s-context",
    });

    await withTempFiles(
      {
        ".env": "",
        "package.json": "{}",
      },
      async (tempDir) => {
        await syncImsCredentials(tempDir);

        const envContent = readFileSync(join(tempDir, ".env"), "utf8");
        expect(envContent).toContain(
          "AIO_COMMERCE_AUTH_IMS_CLIENT_ID=test-client-id",
        );
        expect(envContent).not.toContain("unknown_key");
        expect(envContent).not.toContain("should-be-ignored");
        expect(envContent).not.toContain("another_unknown");
      },
    );
  });

  test("should preserve comments in .env file", async () => {
    vi.mocked(config.get).mockReturnValue([
      { integration_type: "oauth_server_to_server", name: "my-s2s-context" },
    ]);

    vi.mocked(context.get).mockResolvedValue({
      data: {
        client_id: "test-client-id",
      },
      name: "my-s2s-context",
    });

    await withTempFiles(
      {
        ".env": "# This is a comment\nEXISTING=value\n",
        "package.json": "{}",
      },
      async (tempDir) => {
        await syncImsCredentials(tempDir);

        const envContent = readFileSync(join(tempDir, ".env"), "utf8");
        expect(envContent).toContain("# This is a comment");
        expect(envContent).toContain("EXISTING=value");
        expect(envContent).toContain(
          "AIO_COMMERCE_AUTH_IMS_CLIENT_ID=test-client-id",
        );
      },
    );
  });

  test("should quote values with spaces", async () => {
    vi.mocked(config.get).mockReturnValue([
      { integration_type: "oauth_server_to_server", name: "my-s2s-context" },
    ]);

    vi.mocked(context.get).mockResolvedValue({
      data: {
        scopes: "scope1 scope2 scope3",
      },
      name: "my-s2s-context",
    });

    await withTempFiles(
      {
        ".env": "",
        "package.json": "{}",
      },
      async (tempDir) => {
        await syncImsCredentials(tempDir);

        const envContent = readFileSync(join(tempDir, ".env"), "utf8");
        expect(envContent).toContain(
          'AIO_COMMERCE_AUTH_IMS_SCOPES="scope1 scope2 scope3"',
        );
      },
    );
  });

  test("should sync all supported IMS keys", async () => {
    vi.mocked(config.get).mockReturnValue([
      { integration_type: "oauth_server_to_server", name: "my-s2s-context" },
    ]);

    vi.mocked(context.get).mockResolvedValue({
      data: {
        client_id: "test-client-id",
        client_secrets: "test-secret",
        ims_org_id: "org-id-456",
        scopes: "scope1,scope2",
        technical_account_email: "test@example.com",
        technical_account_id: "tech-account-123",
      },
      name: "my-s2s-context",
    });

    await withTempFiles(
      {
        ".env": "",
        "package.json": "{}",
      },
      async (tempDir) => {
        await syncImsCredentials(tempDir);

        const envContent = readFileSync(join(tempDir, ".env"), "utf8");
        expect(envContent).toContain(
          "AIO_COMMERCE_AUTH_IMS_CLIENT_ID=test-client-id",
        );
        expect(envContent).toContain(
          "AIO_COMMERCE_AUTH_IMS_CLIENT_SECRETS=test-secret",
        );
        expect(envContent).toContain(
          "AIO_COMMERCE_AUTH_IMS_TECHNICAL_ACCOUNT_EMAIL=test@example.com",
        );
        expect(envContent).toContain(
          "AIO_COMMERCE_AUTH_IMS_TECHNICAL_ACCOUNT_ID=tech-account-123",
        );
        expect(envContent).toContain(
          "AIO_COMMERCE_AUTH_IMS_SCOPES=scope1,scope2",
        );
        expect(envContent).toContain("AIO_COMMERCE_AUTH_IMS_ORG_ID=org-id-456");
      },
    );
  });

  test("should use first oauth_server_to_server credential when multiple exist", async () => {
    vi.mocked(config.get).mockReturnValue([
      { integration_type: "jwt", name: "jwt-context" },
      { integration_type: "oauth_server_to_server", name: "first-s2s" },
      { integration_type: "oauth_server_to_server", name: "second-s2s" },
    ]);

    vi.mocked(context.get).mockResolvedValue({
      data: {
        client_id: "first-client-id",
      },
      name: "first-s2s",
    });

    await withTempFiles(
      {
        ".env": "",
        "package.json": "{}",
      },
      async (tempDir) => {
        await syncImsCredentials(tempDir);

        expect(context.get).toHaveBeenCalledWith("first-s2s");
        const envContent = readFileSync(join(tempDir, ".env"), "utf8");
        expect(envContent).toContain(
          "AIO_COMMERCE_AUTH_IMS_CLIENT_ID=first-client-id",
        );
      },
    );
  });
});

describe("setNodeEnv", () => {
  test("should create the .env file when it does not exist", async () => {
    await withTempFiles({ "package.json": "{}" }, async (tempDir) => {
      await setNodeEnv("production", tempDir);

      const envPath = join(tempDir, ".env");
      expect(existsSync(envPath)).toBe(true);
      expect(readFileSync(envPath, "utf8")).toContain("NODE_ENV=production");
    });
  });

  test("should add NODE_ENV when absent from an existing .env file", async () => {
    await withTempFiles(
      {
        ".env": "EXISTING_VAR=existing\n",
        "package.json": "{}",
      },
      async (tempDir) => {
        await setNodeEnv("development", tempDir);

        const envContent = readFileSync(join(tempDir, ".env"), "utf8");
        expect(envContent).toContain("EXISTING_VAR=existing");
        expect(envContent).toContain("NODE_ENV=development");
      },
    );
  });

  test("should upsert NODE_ENV when already present", async () => {
    await withTempFiles(
      {
        ".env": "NODE_ENV=development\n",
        "package.json": "{}",
      },
      async (tempDir) => {
        await setNodeEnv("production", tempDir);

        const envContent = readFileSync(join(tempDir, ".env"), "utf8");
        expect(envContent).toContain("NODE_ENV=production");
        expect(envContent).not.toContain("NODE_ENV=development");
      },
    );
  });
});

describe("setEnvVars", () => {
  test("should create the .env file with the variables", async () => {
    await withTempFiles({ "package.json": "{}" }, (tempDir) => {
      setEnvVars(tempDir, {
        AIO_FAIL_ON_HOOK_ERROR: "pre-app-build",
        AIO_RELOAD_CONFIG_ON_PRE_HOOKS: "pre-app-build",
      });

      expect(readFileSync(join(tempDir, ".env"), "utf8")).toBe(
        "\nAIO_FAIL_ON_HOOK_ERROR=pre-app-build\nAIO_RELOAD_CONFIG_ON_PRE_HOOKS=pre-app-build",
      );
    });
  });

  test("should keep existing variables and replace stale values", async () => {
    await withTempFiles(
      {
        ".env": "EXISTING_VAR=existing\nAIO_FAIL_ON_HOOK_ERROR=true\n",
        "package.json": "{}",
      },
      (tempDir) => {
        setEnvVars(tempDir, {
          AIO_FAIL_ON_HOOK_ERROR: "pre-app-build",
          AIO_RELOAD_CONFIG_ON_PRE_HOOKS: "pre-app-build",
        });

        expect(readFileSync(join(tempDir, ".env"), "utf8")).toBe(
          "EXISTING_VAR=existing\nAIO_FAIL_ON_HOOK_ERROR=pre-app-build\n\nAIO_RELOAD_CONFIG_ON_PRE_HOOKS=pre-app-build",
        );
      },
    );
  });

  test("should not change a .env that already has both variables", async () => {
    const envContent =
      "AIO_FAIL_ON_HOOK_ERROR=pre-app-build\nAIO_RELOAD_CONFIG_ON_PRE_HOOKS=pre-app-build\n";

    await withTempFiles(
      { ".env": envContent, "package.json": "{}" },
      (tempDir) => {
        setEnvVars(tempDir, {
          AIO_FAIL_ON_HOOK_ERROR: "pre-app-build",
          AIO_RELOAD_CONFIG_ON_PRE_HOOKS: "pre-app-build",
        });

        expect(readFileSync(join(tempDir, ".env"), "utf8")).toBe(envContent);
      },
    );
  });
});
