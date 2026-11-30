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

import { describe, expect, test } from "vitest";

import {
  createInstanceClient,
  problem,
  serve,
  serveJson,
} from "#test/fixtures/clients";
import { EXTENSION } from "#test/fixtures/responses";
import { setupApiTestLifecycle } from "#test/setup/api";

setupApiTestLifecycle();

const client = createInstanceClient();
const WORKSPACE = { projectId: "project-1", workspaceId: "ws-1" };

describe("previewAssociation", () => {
  test("posts the project and the workspace with the Commerce instance headers", async () => {
    const answer = {
      app: {
        appId: "app-1",
        displayName: "My App",
        projectId: "project-1",
        version: "1.0.0",
        workspaceId: "ws-1",
      },
      appConfig: { metadata: { displayName: "My App", version: "1.0.0" } },
      canAssociate: true,
    };
    const received = serveJson(answer);

    await expect(client.previewAssociation(WORKSPACE)).resolves.toEqual(answer);
    expect(received.request).toMatchObject({
      method: "POST",
      path: "/v1/extensions/association/preview",
    });
    expect(JSON.parse(received.request?.body ?? "")).toEqual(WORKSPACE);
    expect(received.request?.headers.get("x-ac-url")).toBe(
      "https://commerce.example.com",
    );
    expect(received.request?.headers.get("x-ac-env")).toBe("paas");
  });

  test.each([
    {
      canAssociate: false,
      message: "Invalid config",
      reasonCode: "invalid-app-config",
    },
    {
      canAssociate: false,
      existingAssociationId: "ext-1",
      reasonCode: "duplicate-association",
    },
    {
      canAssociate: false,
      existingAssociationId: "ext-1",
      existingCommerceId: "commerce-2",
      reasonCode: "workspace-already-associated",
    },
  ])("returns the $reasonCode verdict", async (answer) => {
    serveJson(answer);

    await expect(client.previewAssociation(WORKSPACE)).resolves.toEqual(answer);
  });

  test.each([
    ["a refusal without a reason", { canAssociate: false }],
    ["an unknown reason", { canAssociate: false, reasonCode: "too-many-apps" }],
  ])("rejects %s", async (_, answer) => {
    serveJson(answer);

    await expect(client.previewAssociation(WORKSPACE)).rejects.toThrow(
      "unexpected answer",
    );
  });
});

describe("createAssociation", () => {
  test("posts the project and the workspace and returns the created extension", async () => {
    const answer = {
      ...EXTENSION,
      currentStatus: "ASSOCIATED",
      scopeSync: "STALE",
    };
    const received = serveJson(answer, 201);

    await expect(client.createAssociation(WORKSPACE)).resolves.toEqual({
      association: answer,
      kind: "associated",
    });
    expect(received.request).toMatchObject({
      method: "POST",
      path: "/v1/extensions/association",
    });
    expect(JSON.parse(received.request?.body ?? "")).toEqual(WORKSPACE);
    expect(received.request?.headers.get("x-ac-env")).toBe("paas");
  });

  test("returns workspace-already-associated with the association on another instance", async () => {
    serve(() =>
      problem(409, {
        code: "workspace-already-associated",
        commerceId: "commerce-2",
        detail:
          "This workspace is already associated with another Commerce instance in this org.",
        existingId: "ext-2",
      }),
    );

    await expect(client.createAssociation(WORKSPACE)).resolves.toEqual({
      commerceId: "commerce-2",
      existingId: "ext-2",
      kind: "workspace-already-associated",
      message:
        "This workspace is already associated with another Commerce instance in this org.",
    });
  });

  test.each([
    [
      "the existing association",
      { divergent: false, existingId: "ext-1" },
      { divergent: false, existingId: "ext-1" },
    ],
    ["no existing association", { divergent: true }, { divergent: true }],
  ])("returns duplicate-association with %s", async (_, extra, details) => {
    serve(() =>
      problem(409, {
        code: "duplicate-association",
        detail: "An association for this workspace already exists in this org.",
        ...extra,
      }),
    );

    await expect(client.createAssociation(WORKSPACE)).resolves.toEqual({
      ...details,
      kind: "duplicate-association",
      message: "An association for this workspace already exists in this org.",
    });
  });

  test("rejects an unknown scope sync outcome", async () => {
    serveJson({ ...EXTENSION, scopeSync: "DONE" });

    await expect(client.createAssociation(WORKSPACE)).rejects.toThrow(
      "unexpected answer",
    );
  });
});
