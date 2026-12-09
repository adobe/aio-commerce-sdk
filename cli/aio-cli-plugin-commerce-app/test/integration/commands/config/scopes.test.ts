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

import { writeFile } from "node:fs/promises";
import { join } from "node:path";

import { HttpResponse, http } from "msw";
import { describe, expect, test } from "vitest";

import ConfigScopesList from "#commands/app/config/scopes/list/index";
import ConfigScopesSync from "#commands/app/config/scopes/sync/index";
import ConfigScopesUnsync from "#commands/app/config/scopes/unsync/index";
import { INSTANCE_URL, ORG_ID } from "#test/fixtures/cams";
import { runJson } from "#test/fixtures/run-command";
import {
  SCOPE_TREE_URL,
  SCOPES,
  setupBusinessConfigTest,
  WEBSITE_ID,
} from "#test/setup/business-config";
import { camsRequests, camsServer } from "#test/setup/cams";

const cams = setupBusinessConfigTest();

const COMMERCE_PATH = new URL(`${SCOPE_TREE_URL}/commerce`).pathname;

/** The scope tree once the Commerce scopes are synced: a website, its store and a store view. */
const SYNCED_SCOPES = [
  ...SCOPES,
  {
    children: [
      {
        children: [
          {
            children: [
              {
                code: "default",
                id: "commerce-store-view",
                label: "Default Store View",
                level: "store_view",
              },
            ],
            code: "main_store",
            id: "commerce-store",
            label: "Main Store",
            level: "store",
          },
        ],
        code: "main",
        id: "commerce-website",
        label: "Main Website",
        level: "website",
      },
    ],
    code: "commerce",
    id: "commerce-id",
    label: "Commerce",
    level: "commerce",
  },
];

/** Serves the scope tree `scopes` and records every request to the Commerce scopes. */
function serveCommerceScopes(
  scopes: object[],
  sync: { status: number; body: object } = {
    body: { scopes: SYNCED_SCOPES, synced: true },
    status: 200,
  },
) {
  const requests: Request[] = [];

  camsServer.use(
    http.get(SCOPE_TREE_URL, () => HttpResponse.json({ scopes })),
    http.post(`${SCOPE_TREE_URL}/commerce`, ({ request }) => {
      requests.push(request.clone());
      return HttpResponse.json(sync.body, { status: sync.status });
    }),
    http.delete(`${SCOPE_TREE_URL}/commerce`, ({ request }) => {
      requests.push(request.clone());
      return HttpResponse.json({
        message: "Commerce scopes unsynced successfully",
      });
    }),
  );

  return requests;
}

describe("aio commerce app config scopes list", () => {
  test("returns every scope with its children, without an instance", async () => {
    await writeFile(join(cams.projectDir, ".aio"), "{}\n");

    const { exitCode, json } = await runJson(ConfigScopesList);

    expect(exitCode).toBe(0);
    expect(json.scopes).toEqual([
      {
        children: [
          {
            children: [
              {
                children: [],
                code: "default",
                id: "store-view-default",
                label: "Default Store View",
                level: "store_view",
              },
            ],
            code: "base",
            id: WEBSITE_ID,
            label: "Main Website",
            level: "website",
          },
          {
            children: [],
            code: "default",
            id: "website-default",
            label: "Second Website",
            level: "website",
          },
        ],
        code: "global",
        id: "global-id",
        label: "Global",
        level: "global",
      },
    ]);
  });
});

describe("aio commerce app config scopes sync", () => {
  test("syncs the scopes of the instance's base URL and type", async () => {
    const requests = serveCommerceScopes(SCOPES);

    const { exitCode, json } = await runJson(ConfigScopesSync);

    expect(exitCode).toBe(0);
    expect(json).toMatchObject({
      instance: { baseUrl: INSTANCE_URL, type: "paas" },
      outcome: "synced",
      scopes: [{ code: "global" }, { code: "commerce" }],
    });
    await expect(requests[0]?.json()).resolves.toEqual({
      commerceBaseUrl: INSTANCE_URL,
      commerceEnv: "paas",
    });
    expect(requests[0]?.headers.get("x-gw-ims-org-id")).toBe(ORG_ID);
  });

  test("fails with commerce-scopes-not-synced when the app kept the scopes it had", async () => {
    serveCommerceScopes(SCOPES, {
      body: { scopes: SCOPES, synced: false },
      status: 203,
    });

    const { exitCode, json } = await runJson(ConfigScopesSync);

    expect(exitCode).toBe(1);
    expect(json.error.code).toBe("commerce-scopes-not-synced");
  });

  test("keeps the app's reason for a failed sync in details.service", async () => {
    serveCommerceScopes(SCOPES, {
      body: {
        error: "commerce-401",
        message: "An internal server error occurred",
      },
      status: 500,
    });

    const { exitCode, json } = await runJson(ConfigScopesSync);

    expect(exitCode).toBe(1);
    expect(json.error).toMatchObject({
      code: "business-config-request-failed",
      details: { service: { code: "500", message: "commerce-401" } },
    });
  });
});

describe("aio commerce app config scopes unsync", () => {
  test("removes the Commerce scopes", async () => {
    serveCommerceScopes(SYNCED_SCOPES);

    const { exitCode, json } = await runJson(ConfigScopesUnsync, ["--yes"]);

    expect(exitCode).toBe(0);
    expect(json).toEqual({ outcome: "unsynced" });
    expect(camsRequests).toContain(`DELETE ${COMMERCE_PATH}`);
  });

  test("changes nothing when the tree has no Commerce scopes", async () => {
    serveCommerceScopes(SCOPES);

    const { exitCode, json } = await runJson(ConfigScopesUnsync, ["--yes"]);

    expect(exitCode).toBe(0);
    expect(json).toEqual({ outcome: "unchanged" });
    expect(camsRequests).not.toContain(`DELETE ${COMMERCE_PATH}`);
  });

  test("--dry-run previews the removal without it", async () => {
    serveCommerceScopes(SYNCED_SCOPES);

    const { exitCode, json } = await runJson(ConfigScopesUnsync, ["--dry-run"]);

    expect(exitCode).toBe(0);
    expect(json).toMatchObject({
      changes: [{ action: "unsync", id: "commerce", resource: "scope" }],
      dryRun: true,
      target: { instance: null, org: ORG_ID, workspace: { id: "ws-1" } },
    });
    expect(camsRequests).not.toContain(`DELETE ${COMMERCE_PATH}`);
  });
});
