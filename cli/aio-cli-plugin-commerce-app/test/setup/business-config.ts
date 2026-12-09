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

import { HttpResponse, http } from "msw";
import { beforeEach, vi } from "vitest";

import { fixtureFiles, writeProjectFiles } from "#test/fixtures/project";
import { bindProject, camsServer, setupCamsTest } from "#test/setup/cams";

const ACTIONS_URL = "https://ns-1.adobeioruntime.net/api/v1/web/app-management";

/** The URL of the deployed `scope-tree` action of the test project. */
export const SCOPE_TREE_URL = `${ACTIONS_URL}/scope-tree`;

/** The URL of the deployed `config` action of the test project. */
export const CONFIG_URL = `${ACTIONS_URL}/config`;

/** The `method path` of a request to the `config` action, as `camsRequests` lists it. */
export const CONFIG_PATH = new URL(CONFIG_URL).pathname;

/** The id of the website `base`. */
export const WEBSITE_ID = "6f1c2a1e-8d1b-4f6e-9d2a-3b7c5e9f0a11";

/** The app's scope tree: `default` is the code of a website and of a store view. */
export const SCOPES = [
  {
    children: [
      {
        children: [
          {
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
];

/** The schema the deployed config action answers with, for a PaaS instance. */
export const SCHEMA = [
  {
    default: "https://api.example.com",
    description: "Where the app sends orders.",
    label: "API URL",
    name: "api_url",
    type: "url",
  },
  { default: "", label: "API key", name: "api_key", type: "password" },
  {
    default: "ground",
    label: "Carrier",
    name: "carrier",
    options: [
      { label: "Ground", value: "ground" },
      { label: "Air", value: "air" },
    ],
    selectionMode: "single",
    type: "list",
  },
  {
    default: [],
    label: "Regions",
    name: "regions",
    options: [
      { label: "Europe", value: "eu" },
      { label: "United States", value: "us" },
    ],
    selectionMode: "multiple",
    type: "list",
  },
  { default: false, label: "Enabled", name: "enabled", type: "boolean" },
];

/** The values at the website `base`: its own, its parent's and the defaults. */
export const WEBSITE_VALUES = [
  {
    name: "api_url",
    origin: { code: "base", level: "website" },
    value: "https://eu.example.com",
  },
  { name: "api_key", origin: { code: "default", level: "system" }, value: "" },
  {
    name: "carrier",
    origin: { code: "global", level: "global" },
    value: "air",
  },
  {
    name: "regions",
    origin: { code: "base", level: "website" },
    value: ["eu", "us"],
  },
  {
    name: "enabled",
    origin: { code: "default", level: "system" },
    value: false,
  },
];

/**
 * Runs every test of the file as {@link setupCamsTest} does, in a project whose app config has the
 * business configuration actions, deployed in Runtime namespace `ns-1`, and bound to a PaaS
 * instance. The scope-tree action answers with {@link SCOPES}.
 */
export function setupBusinessConfigTest() {
  const cams = setupCamsTest();

  beforeEach(async () => {
    await writeProjectFiles(
      cams.projectDir,
      await fixtureFiles("business-config/project"),
    );
    await bindProject(cams.projectDir);
    vi.stubEnv("AIO_RUNTIME_NAMESPACE", "ns-1");
    camsServer.use(
      http.get(SCOPE_TREE_URL, () => HttpResponse.json({ scopes: SCOPES })),
    );
  });

  return cams;
}

/**
 * Serves the config action: {@link SCHEMA} and `values` at any scope, and a saved PATCH.
 *
 * @param values - The values the action answers with.
 *
 * @returns Each request the action got, in order.
 */
export function serveConfig(values: object[] = WEBSITE_VALUES) {
  const requests: Request[] = [];
  const record = ({ request }: { request: Request }) => {
    requests.push(request.clone());
  };

  camsServer.use(
    http.get(CONFIG_URL, (info) => {
      record(info);
      return HttpResponse.json({
        schema: SCHEMA,
        values: {
          config: values,
          scope: { code: "base", id: WEBSITE_ID, level: "website" },
        },
      });
    }),
    http.patch(CONFIG_URL, (info) => {
      record(info);
      return HttpResponse.json({ message: "Configuration updated" });
    }),
  );

  return requests;
}
