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

/// <reference path="../build-variables.d.ts" />

import { posix } from "node:path";

import { BACKEND_UI_V2_EXTENSION_POINT_ID, getExtensionFolder } from "./paths";
import { WEB_SRC_BABEL_CONFIG, WEB_SRC_TEMPLATES } from "./templates";

import type { PackageNeeds, Scaffold } from "./types";

/** The web-src folder of the Admin UI extension point, relative to the project root. */
const WEB_SRC_DIR = posix.join(
  getExtensionFolder(BACKEND_UI_V2_EXTENSION_POINT_ID),
  "web-src",
);

/** The placeholder of the app title in the web-src templates. */
const APP_TITLE_PLACEHOLDER = "APP_TITLE";
const JSX_FILE = /\.jsx$/u;

/** The Babel packages that the web-src `.babelrc` needs. */
const BABEL_DEV_DEPENDENCIES = {
  "@babel/core": __BABEL_CORE_VERSION__,
  "@babel/preset-react": __BABEL_PRESET_REACT_VERSION__,
};

/** The content of the web-src `tsconfig.json`. */
const WEB_SRC_TYPESCRIPT_CONFIG = {
  compilerOptions: {
    allowImportingTsExtensions: true,
    allowJs: true,
    checkJs: true,
    jsx: "react-jsx",
    jsxImportSource: "react",
    module: "esnext",
    moduleResolution: "bundler",
    noEmit: true,
    rewriteRelativeImportExtensions: false,
  },
  extends: ["@tsconfig/bases/recommended"],
  include: ["src/**/*.js", "src/**/*.ts", "src/**/*.tsx", "src/**/*.jsx"],
};

/** Settings Parcel needs to bundle React Spectrum S2 and the ESM exports of lib-admin-ui. */
const PARCEL_FIELDS = [
  {
    // https://react-spectrum.adobe.com/getting-started#framework-setup
    path: ["@parcel/bundler-default", "manualSharedBundles"],
    value: [
      {
        assets: [
          "**/@react-spectrum/s2/**",
          `${WEB_SRC_DIR}/*.{js,jsx,ts,tsx}`,
        ],
        name: "s2-styles",
        types: ["css"],
      },
    ],
  },
  { path: ["@parcel/resolver-default", "packageExports"], value: true },
];

/** The import alias of the web-src source folder. */
export const WEB_SRC_IMPORT_ALIAS = {
  "#web/*": `./${WEB_SRC_DIR}/src/*`,
};

/**
 * A web-src template as a TypeScript file: `.jsx` files and the imports of them become `.tsx`.
 *
 * @param path - The template path.
 * @param content - The template content.
 */
function toTypeScript(path: string, content: string) {
  return {
    content: content.replaceAll('.jsx"', '.tsx"'),
    path: path.replace(JSX_FILE, ".tsx"),
  };
}

/**
 * The web-src scaffolds of an Admin UI with a view.
 *
 * @param appTitle - The title of the generated page.
 * @param typeScript - Whether the scaffold uses TypeScript.
 */
export function describeWebSrcScaffolds(
  appTitle: string,
  typeScript: boolean,
): Scaffold[] {
  const entrypoint = posix.join(WEB_SRC_DIR, "index.html");
  const files: Record<string, string> = {};

  for (const [templatePath, template] of Object.entries(WEB_SRC_TEMPLATES)) {
    const { path, content } = typeScript
      ? toTypeScript(templatePath, template)
      : { content: template, path: templatePath };

    files[posix.join(WEB_SRC_DIR, path)] = content.replaceAll(
      APP_TITLE_PLACEHOLDER,
      appTitle,
    );
  }

  const packageNeeds: PackageNeeds = {
    dependencies: {
      "@adobe/aio-commerce-lib-admin-ui": __LIB_ADMIN_UI_RANGE__,
      "@react-spectrum/s2": __SPECTRUM_S2_VERSION__,
      react: __REACT_VERSION__,
      "react-dom": __REACT_DOM_VERSION__,
    },
    devDependencies: {
      ...BABEL_DEV_DEPENDENCIES,
      "@types/react": __REACT_TYPES_VERSION__,
      "@types/react-dom": __REACT_DOM_TYPES_VERSION__,
    },
    fields: PARCEL_FIELDS,
  };

  if (typeScript) {
    const tsconfigPath = posix.join(WEB_SRC_DIR, "tsconfig.json");
    files[tsconfigPath] =
      `${JSON.stringify(WEB_SRC_TYPESCRIPT_CONFIG, null, 2)}\n`;

    packageNeeds.scripts = [
      {
        command: `tsc --noEmit -p ${tsconfigPath}`,
        name: "typecheck:web-src",
        partOf: "typecheck",
      },
    ];
  }

  return [
    { files, package: packageNeeds, unlessExists: [entrypoint] },
    {
      files: { [posix.join(WEB_SRC_DIR, ".babelrc")]: WEB_SRC_BABEL_CONFIG },
      package: { devDependencies: BABEL_DEV_DEPENDENCIES },
    },
  ];
}
