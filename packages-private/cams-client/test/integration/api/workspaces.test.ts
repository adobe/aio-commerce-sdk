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

import { createWorkspaceClient, serveJson } from "#test/fixtures/clients";
import { setupApiTestLifecycle } from "#test/setup/api";

setupApiTestLifecycle();

const client = createWorkspaceClient();

describe("getWorkspaceExtension", () => {
  test("gets the extension of the workspace that is not unassociated, with its id, scope and status", async () => {
    const received = serveJson([
      { currentStatus: "UNASSOCIATED", id: "ext-0" },
      {
        currentStatus: "INSTALLED",
        id: "ext-1",
        scope: { commerceId: "commerce-1" },
        title: "My App",
      },
    ]);

    await expect(
      client.getWorkspaceExtension({ workspaceId: "ws/1" }),
    ).resolves.toEqual({
      currentStatus: "INSTALLED",
      id: "ext-1",
      scope: { commerceId: "commerce-1" },
    });
    expect(received).toMatchObject([
      { method: "GET", path: "/v1/workspaces/ws%2F1/extensions" },
    ]);
  });

  test.each([
    { extensions: [], name: "no extension" },
    {
      extensions: [{ currentStatus: "UNASSOCIATED", id: "ext-0" }],
      name: "only unassociated extensions",
    },
  ])("returns null when the workspace has $name", async ({ extensions }) => {
    serveJson(extensions);

    await expect(
      client.getWorkspaceExtension({ workspaceId: "ws-1" }),
    ).resolves.toBeNull();
  });
});
