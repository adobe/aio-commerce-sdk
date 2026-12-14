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

import { createTempAioConfig } from "@adobe/aio-cli-lib-commerce/testing";
import {
  withChdir,
  withTempFiles,
} from "@aio-commerce-sdk/test-utils/filesystem";
import { beforeEach, describe, expect, test, vi } from "vitest";

import { readActionUrls } from "#lib/business-config/api";

const BASE_PROJECT = {
  "app.config.yaml": [
    "extensions:",
    "  commerce/backend-ui/2:",
    "    $include: src/commerce-backend-ui-2/ext.config.yaml",
    "",
  ].join("\n"),
  "package.json": '{ "name": "test-app", "version": "1.0.0" }\n',
  "src/commerce-backend-ui-2/ext.config.yaml": [
    "runtimeManifest:",
    "  packages:",
    "    app-management:",
    "      actions:",
    "        config:",
    "          function: config.js",
    "          web: yes",
    "        scope-tree:",
    "          function: scope-tree.js",
    "          web: yes",
    "",
  ].join("\n"),
};

describe("readActionUrls", () => {
  beforeEach(async () => {
    const { cleanup } = await createTempAioConfig({ login: false, org: false });
    vi.stubEnv("AIO_RUNTIME_NAMESPACE", "ns-1");

    return async () => {
      vi.unstubAllEnvs();
      await cleanup();
    };
  });

  test.each([
    {
      apihost: undefined,
      expected: {
        config:
          "https://ns-1.adobeioruntime.net/api/v1/web/app-management/config",
        scopeTree:
          "https://ns-1.adobeioruntime.net/api/v1/web/app-management/scope-tree",
      },
      name: "default adobeioruntime.net",
    },
    {
      apihost: "https://deploy-service-1.app-builder.adp.adobe.io/runtime",
      expected: {
        config:
          "https://ns-1.adobeioruntime.net/api/v1/web/app-management/config",
        scopeTree:
          "https://ns-1.adobeioruntime.net/api/v1/web/app-management/scope-tree",
      },
      name: "deploy-service apihost",
    },
    {
      apihost: "https://runtime.example.com/",
      expected: {
        config:
          "https://runtime.example.com/api/v1/web/ns-1/app-management/config",
        scopeTree:
          "https://runtime.example.com/api/v1/web/ns-1/app-management/scope-tree",
      },
      name: "custom HTTPS AIO_RUNTIME_APIHOST",
    },
    {
      apihost: "http://localhost:3233",
      expected: {
        config: "http://localhost:3233/api/v1/web/ns-1/app-management/config",
        scopeTree:
          "http://localhost:3233/api/v1/web/ns-1/app-management/scope-tree",
      },
      name: "http://localhost:3233",
    },
  ])("resolves action URLs for $name", async ({ apihost, expected }) => {
    vi.stubEnv("AIO_RUNTIME_APIHOST", apihost);

    await withTempFiles(BASE_PROJECT, async (dir) => {
      const urls = await withChdir(dir, () => readActionUrls());

      expect(urls).toEqual(expected);
    });
  });

  test("resolves web actions through a custom hostname", async () => {
    await withTempFiles(
      {
        ...BASE_PROJECT,
        "src/commerce-backend-ui-2/ext.config.yaml": [
          "hostname: https://cdn.example.com/",
          BASE_PROJECT["src/commerce-backend-ui-2/ext.config.yaml"],
        ].join("\n"),
      },
      async (dir) => {
        const urls = await withChdir(dir, () => readActionUrls());

        expect(urls).toEqual({
          config:
            "https://ns-1.cdn.example.com/api/v1/web/app-management/config",
          scopeTree:
            "https://ns-1.cdn.example.com/api/v1/web/app-management/scope-tree",
        });
      },
    );
  });

  test("skips an extension point without runtimeManifest", async () => {
    await withTempFiles(
      {
        ...BASE_PROJECT,
        "app.config.yaml": [
          "extensions:",
          "  dx/excshell/1:",
          "    web: src/dx-excshell-1/web-src",
          "  commerce/backend-ui/2:",
          "    $include: src/commerce-backend-ui-2/ext.config.yaml",
          "",
        ].join("\n"),
        "src/dx-excshell-1/web-src/index.html": "<!doctype html>\n",
      },
      async (dir) => {
        const urls = await withChdir(dir, () => readActionUrls());

        expect(urls).toEqual({
          config:
            "https://ns-1.adobeioruntime.net/api/v1/web/app-management/config",
          scopeTree:
            "https://ns-1.adobeioruntime.net/api/v1/web/app-management/scope-tree",
        });
      },
    );
  });

  test("omits /web and skips a custom hostname for a non-web action", async () => {
    await withTempFiles(
      {
        ...BASE_PROJECT,
        "src/commerce-backend-ui-2/ext.config.yaml": [
          "hostname: https://cdn.example.com",
          "runtimeManifest:",
          "  packages:",
          "    app-management:",
          "      actions:",
          "        config:",
          "          function: config.js",
          "          web: no",
          "        scope-tree:",
          "          function: scope-tree.js",
          "          web: yes",
          "",
        ].join("\n"),
      },
      async (dir) => {
        const urls = await withChdir(dir, () => readActionUrls());

        expect(urls).toEqual({
          config:
            "https://ns-1.adobeioruntime.net/api/v1/app-management/config",
          scopeTree:
            "https://ns-1.cdn.example.com/api/v1/web/app-management/scope-tree",
        });
      },
    );
  });
});
