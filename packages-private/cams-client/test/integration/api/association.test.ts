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

import { CommerceSdkValidationError } from "@adobe/aio-commerce-lib-core/error";
import {
  createCamsProblem,
  SAMPLE_EXTENSION,
} from "@aio-commerce-sdk/cams-client/testing";
import { describe, expect, test } from "vitest";

import { CamsClientError } from "#lib/errors";
import { createInstanceClient, serve, serveJson } from "#test/fixtures/clients";
import { setupApiTestLifecycle } from "#test/setup/api";

setupApiTestLifecycle();

const client = createInstanceClient();
const WORKSPACE = { projectId: "project-1", workspaceId: "ws-1" };
const WORKSPACE_BODY = '{"projectId":"project-1","workspaceId":"ws-1"}';

describe("previewAssociation", () => {
  test("posts the project and the workspace and returns the app to associate", async () => {
    const answer = {
      app: {
        appId: "app-1",
        displayName: "My App",
        projectId: "project-1",
        projectName: "my-project",
        version: "1.0.0",
        workspaceId: "ws-1",
        workspaceName: "Stage",
      },
      appConfig: { metadata: { displayName: "My App", version: "1.0.0" } },
      canAssociate: true,
    };
    const received = serveJson(answer);

    await expect(client.previewAssociation(WORKSPACE)).resolves.toEqual(answer);
    expect(received).toMatchObject([
      {
        body: WORKSPACE_BODY,
        method: "POST",
        path: "/v1/extensions/association/preview",
      },
    ]);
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
      message:
        "This workspace is already associated with this Commerce instance.",
      reasonCode: "duplicate-association",
    },
    {
      canAssociate: false,
      existingAssociationId: "ext-1",
      existingCommerceId: "commerce-2",
      message:
        "This workspace is already associated with another Commerce instance in this org.",
      reasonCode: "workspace-already-associated",
    },
  ])("returns the $reasonCode verdict", async (answer) => {
    serveJson(answer);

    await expect(client.previewAssociation(WORKSPACE)).resolves.toEqual(answer);
  });
});

describe("createAssociation", () => {
  test("posts the project and the workspace and returns the created extension", async () => {
    const answer = {
      ...SAMPLE_EXTENSION,
      currentStatus: "ASSOCIATED",
      scopeSync: "STALE",
    };
    const received = serveJson(answer, 201);

    await expect(client.createAssociation(WORKSPACE)).resolves.toEqual({
      association: answer,
      kind: "associated",
    });
    expect(received).toMatchObject([
      {
        body: WORKSPACE_BODY,
        method: "POST",
        path: "/v1/extensions/association",
      },
    ]);
  });

  test.each([
    {
      details: { divergent: true, existingId: "ext-1" },
      name: "with the association that exists",
    },
    {
      details: { divergent: true },
      name: "from a concurrent create, without the association",
    },
  ])("returns duplicate-association $name", async ({ details }) => {
    serve(() =>
      createCamsProblem("duplicate-association", {
        detail: "Already associated.",
        ...details,
      }),
    );

    await expect(client.createAssociation(WORKSPACE)).resolves.toEqual({
      kind: "duplicate-association",
      message: "Already associated.",
      ...details,
    });
  });

  test("throws for a duplicate-association without the divergent flag", async () => {
    serve(() =>
      createCamsProblem("duplicate-association", {
        detail: "Already associated.",
        existingId: "ext-1",
      }),
    );

    const call = client.createAssociation(WORKSPACE);

    await expect(call).rejects.toBeInstanceOf(CamsClientError);
    await expect(call).rejects.toMatchObject({
      cause: expect.any(CommerceSdkValidationError),
    });
  });

  test("returns workspace-already-associated with the association on another instance", async () => {
    serve(() =>
      createCamsProblem("workspace-already-associated", {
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
});
