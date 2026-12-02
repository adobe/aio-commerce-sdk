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
  CamsClientError,
  createCamsInstanceApiClient,
  createCamsWorkspaceApiClient,
} from "@aio-commerce-sdk/cams-client";
import { HttpResponse, http } from "msw";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { CAMS_URL_ENV_VAR } from "#deprecated/commands/common/cams/config";
import {
  createCamsContext,
  findWorkspaceExtension,
  getUserToken,
  requireCommerceInstance,
} from "#deprecated/commands/common/cams/context";
import { camsWorkspaceExtension } from "#test/fixtures/cams";
import { apiServer, setupApiTestLifecycle } from "#test/setup/api";

const { aio, ims } = vi.hoisted(() => ({
  aio: { getAioCliEnv: vi.fn(), getAioProjectContext: vi.fn() },
  ims: { context: { getCurrent: vi.fn() }, getToken: vi.fn() },
}));

vi.mock("@aio-commerce-sdk/scripting-utils/aio", () => aio);
vi.mock("@adobe/aio-lib-ims", () => ({ default: ims }));
vi.mock("@aio-commerce-sdk/cams-client", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("@aio-commerce-sdk/cams-client")>();
  return {
    ...original,
    createCamsInstanceApiClient: vi.fn(original.createCamsInstanceApiClient),
    createCamsWorkspaceApiClient: vi.fn(original.createCamsWorkspaceApiClient),
  };
});

const SERVICE = "https://service.example.com";
const LOOKUP_URL = `${SERVICE}/v1/workspaces/workspace-id/extensions`;
const PROJECT = {
  id: "project-id",
  name: "project-name",
  org: { id: "org-id", ims_org_id: "ims-org-id", name: "org-name" },
  title: "Project",
  workspace: { id: "workspace-id", name: "workspace-name", title: "Workspace" },
};
const COMMERCE_INSTANCE = {
  baseUrl: "https://commerce.example.com",
  env: "saas",
} as const;

setupApiTestLifecycle();

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv(CAMS_URL_ENV_VAR, SERVICE);
  aio.getAioCliEnv.mockReturnValue("prod");
  aio.getAioProjectContext.mockReturnValue({ project: PROJECT });
  ims.getToken.mockResolvedValue("token");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("createCamsContext", () => {
  test("creates neither client until its supplier is called", () => {
    const context = createCamsContext();

    expect(createCamsWorkspaceApiClient).not.toHaveBeenCalled();
    expect(createCamsInstanceApiClient).not.toHaveBeenCalled();

    expect(context.createWorkspaceClient()).toHaveProperty(
      "getWorkspaceExtension",
    );
    expect(createCamsWorkspaceApiClient).toHaveBeenCalledExactlyOnceWith({
      auth: { getToken: getUserToken, orgId: "ims-org-id" },
      config: { baseUrl: SERVICE },
    });
    expect(createCamsInstanceApiClient).not.toHaveBeenCalled();

    expect(context.createInstanceClient(COMMERCE_INSTANCE)).toHaveProperty(
      "previewUpgrade",
    );
    expect(createCamsInstanceApiClient).toHaveBeenCalledExactlyOnceWith({
      auth: { getToken: getUserToken, orgId: "ims-org-id" },
      config: { baseUrl: SERVICE, commerceInstance: COMMERCE_INSTANCE },
    });
    expect(ims.getToken).not.toHaveBeenCalled();
  });

  test("preserves a custom token supplier for both clients", () => {
    const getToken = vi.fn(async () => "custom-token");
    const context = createCamsContext(getToken);

    context.createWorkspaceClient();
    context.createInstanceClient(COMMERCE_INSTANCE);

    const params = {
      auth: { getToken, orgId: "ims-org-id" },
      config: { baseUrl: SERVICE },
    };
    expect(createCamsWorkspaceApiClient).toHaveBeenCalledWith(params);
    expect(createCamsInstanceApiClient).toHaveBeenCalledWith({
      ...params,
      config: { ...params.config, commerceInstance: COMMERCE_INSTANCE },
    });
    expect(getToken).not.toHaveBeenCalled();
  });
});

describe("findWorkspaceExtension", () => {
  test("returns the extension without mutating the context or creating an instance client", async () => {
    const extension = camsWorkspaceExtension();
    const requests: Request[] = [];
    apiServer.use(
      http.get(LOOKUP_URL, ({ request }) => {
        requests.push(request);
        return HttpResponse.json([extension]);
      }),
    );
    const context = Object.freeze(createCamsContext());
    const before = { ...context };

    await expect(
      findWorkspaceExtension(context, { headers: { "x-extra": "preserved" } }),
    ).resolves.toEqual(extension);

    expect(context).toEqual(before);
    expect(createCamsInstanceApiClient).not.toHaveBeenCalled();
    expect(requests).toHaveLength(1);
    expect(requests.at(0)?.headers.get("x-extra")).toBe("preserved");
    expect(requests.at(0)?.headers.get("x-org-id")).toBe("ims-org-id");
    expect(requests.at(0)?.headers.has("x-ac-url")).toBe(false);
    expect(requests.at(0)?.headers.has("x-ac-env")).toBe(false);
  });

  test("returns null when the workspace has no extension", async () => {
    apiServer.use(http.get(LOOKUP_URL, () => HttpResponse.json([])));

    await expect(
      findWorkspaceExtension(createCamsContext()),
    ).resolves.toBeNull();
    expect(createCamsInstanceApiClient).not.toHaveBeenCalled();
  });
});

describe("requireCommerceInstance", () => {
  test("reads the explicit instance fields", () => {
    expect(
      requireCommerceInstance(
        camsWorkspaceExtension({
          commerceBaseUrl: COMMERCE_INSTANCE.baseUrl,
          commerceEnv: COMMERCE_INSTANCE.env,
        }),
      ),
    ).toEqual(COMMERCE_INSTANCE);
  });

  test.each([
    ["no extension", null],
    ["no URL", camsWorkspaceExtension({ commerceBaseUrl: null })],
    [
      "no environment",
      camsWorkspaceExtension({ commerceBaseUrl: SERVICE, commerceEnv: null }),
    ],
    [
      "an empty URL",
      camsWorkspaceExtension({ commerceBaseUrl: "", commerceEnv: "saas" }),
    ],
    [
      "null fields",
      camsWorkspaceExtension({ commerceBaseUrl: null, commerceEnv: null }),
    ],
    [
      "only a legacy Commerce id",
      camsWorkspaceExtension({
        commerceBaseUrl: null,
        commerceEnv: null,
        commerceId: Buffer.from(
          "https://commerce.example.com/env/saas",
        ).toString("base64url"),
      }),
    ],
  ] as const)("rejects %s", (_, extension) => {
    expect(() => requireCommerceInstance(extension)).toThrow(CamsClientError);
  });
});
