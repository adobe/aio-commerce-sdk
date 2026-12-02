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

import { readFile } from "node:fs/promises";

import adminUiPkg from "@adobe/aio-commerce-lib-admin-ui/package.json" with {
  type: "json",
};
import libConfigPkg from "@adobe/aio-commerce-lib-config/package.json" with {
  type: "json",
};
import * as v from "valibot";
import { parse } from "yaml";

import spec from "./docs/openapi.json" with { type: "json" };
import pkg from "./package.json" with { type: "json" };

const WorkspaceCatalogsSchema = v.object({
  catalogs: v.object({
    react: v.object({
      "@babel/core": v.string(),
      "@babel/preset-react": v.string(),
      "@react-spectrum/s2": v.string(),
      "@types/react": v.string(),
      "@types/react-dom": v.string(),
      react: v.string(),
      "react-dom": v.string(),
    }),
  }),
});

/**
 * Serializes a value as JavaScript code for TSDown/Vitest define replacement.
 * @param value - The string value to inject.
 */
function defineString(value: string) {
  return JSON.stringify(value);
}

/**
 * Returns a peer dependency range for build-time injection.
 * @param packageName - The peer dependency to resolve.
 */
function getPeerDependencySpecifier(
  packageName: keyof typeof pkg.peerDependencies,
) {
  const specifier = pkg.peerDependencies[packageName];

  if (!specifier) {
    throw new Error(
      `Could not find peer dependency "${packageName}" in package.json.`,
    );
  }

  return defineString(specifier);
}

/** Returns the build variables for TSDown */
export async function getVariables() {
  const workspace = await readFile(
    new URL("../../pnpm-workspace.yaml", import.meta.url),
    "utf-8",
  );
  // tsdown loads this file with Node's own import, which can't resolve the extensionless imports in common-utils' source, so `parseOrThrow` is out of reach.
  const { react } = v.parse(WorkspaceCatalogsSchema, parse(workspace)).catalogs;

  return {
    __BABEL_CORE_VERSION__: defineString(react["@babel/core"]),
    __BABEL_PRESET_REACT_VERSION__: defineString(react["@babel/preset-react"]),
    __LIB_ADMIN_UI_RANGE__: defineString(`^${adminUiPkg.version}`),
    __LIB_CONFIG_RANGE__: defineString(`^${libConfigPkg.version}`),
    __NODE_TYPES_VERSION__: getPeerDependencySpecifier("@types/node"),
    __OPENAPI_VERSION__: defineString(spec.info.version),
    __PKG_VERSION__: defineString(pkg.version),
    __REACT_DOM_TYPES_VERSION__: defineString(react["@types/react-dom"]),
    __REACT_DOM_VERSION__: defineString(react["react-dom"]),
    __REACT_TYPES_VERSION__: defineString(react["@types/react"]),
    __REACT_VERSION__: defineString(react.react),
    __SPECTRUM_S2_VERSION__: defineString(react["@react-spectrum/s2"]),
    __TS_LOADER_VERSION__: getPeerDependencySpecifier("ts-loader"),
    __TSCONFIG_BASES_VERSION__: getPeerDependencySpecifier("@tsconfig/bases"),
    __TYPESCRIPT_VERSION__: getPeerDependencySpecifier("typescript"),
  };
}

declare global {
  const __BABEL_CORE_VERSION__: string;
  const __BABEL_PRESET_REACT_VERSION__: string;
  const __NODE_TYPES_VERSION__: string;
  const __REACT_VERSION__: string;
  const __REACT_DOM_VERSION__: string;
  const __REACT_DOM_TYPES_VERSION__: string;
  const __REACT_TYPES_VERSION__: string;
  const __SPECTRUM_S2_VERSION__: string;
  const __TSCONFIG_BASES_VERSION__: string;
  const __TS_LOADER_VERSION__: string;
  const __TYPESCRIPT_VERSION__: string;

  const __LIB_ADMIN_UI_RANGE__: string;
  const __LIB_CONFIG_RANGE__: string;
  const __PKG_VERSION__: string;
  const __OPENAPI_VERSION__: string;
}
