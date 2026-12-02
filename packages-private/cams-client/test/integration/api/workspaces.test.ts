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
import { EXTENSION } from "#test/fixtures/responses";
import { setupApiTestLifecycle } from "#test/setup/api";

setupApiTestLifecycle();

const client = createWorkspaceClient();
const UNASSOCIATED = {
  ...EXTENSION,
  currentStatus: "UNASSOCIATED",
  expiresAt: "2026-02-01T00:00:00Z",
  id: "ext-0",
};

describe("getWorkspaceExtension", () => {
  test("gets the extension of the workspace that is not unassociated, with its id, scope and status", async () => {
    const received = serveJson([UNASSOCIATED, EXTENSION]);

    await expect(
      client.getWorkspaceExtension({ workspaceId: "ws/1" }),
    ).resolves.toEqual({
      currentStatus: "INSTALLED",
      id: "ext-1",
      scope: EXTENSION.scope,
    });
    expect(received).toMatchObject([
      { method: "GET", path: "/v1/workspaces/ws%2F1/extensions" },
    ]);
  });

  test.each([
    { extensions: [], name: "no extension" },
    {
      extensions: [UNASSOCIATED],
      name: "only unassociated extensions",
    },
  ])("returns null when the workspace has $name", async ({ extensions }) => {
    serveJson(extensions);

    await expect(
      client.getWorkspaceExtension({ workspaceId: "ws-1" }),
    ).resolves.toBeNull();
  });
});
