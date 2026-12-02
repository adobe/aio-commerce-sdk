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

import { generateCode, parseExpression, parseModule } from "magicast";

import type { PackageNeeds } from "@adobe/aio-commerce-lib-app/project";
import type { ProjectFiles } from "#project/files";

/** The webpack config files App Builder reads at the project root, in the order it looks for them. */
const WEBPACK_CONFIG_PATHS = ["webpack-config.js", "webpack-config.cjs"];
const NEW_WEBPACK_CONFIG_PATH = "webpack-config.cjs";

const TYPESCRIPT_RULE = `{
  exclude: /node_modules/u,
  test: /\\.[cm]?tsx?$/u,
  use: { loader: "ts-loader", options: { compilerOptions: { noEmit: false } } },
}`;

const TYPESCRIPT_RESOLVE = `{
  extensionAlias: { ".cjs": [".cjs", ".cts"], ".js": [".js", ".ts"], ".mjs": [".mjs", ".mts"] },
  extensions: [".ts", ".tsx", ".mts", ".cts"],
}`;

/** What App Builder's webpack build needs to compile TypeScript actions, as a webpack config. */
export const TYPESCRIPT_WEBPACK_CONFIG = `"use strict";

module.exports = {
  module: { rules: [${TYPESCRIPT_RULE}] },
  resolve: ${TYPESCRIPT_RESOLVE},
};
`;

/** The loader the TypeScript rule uses. */
const TYPESCRIPT_LOADER_PACKAGE: PackageNeeds = {
  devDependencies: { "ts-loader": "^9.6.2" },
};

/** How the webpack build compiles TypeScript actions after a sync. */
export type WebpackTypeScript =
  | { status: "not-needed" }
  | {
      /** `present` when the config had a rule, `added` or `created` when the sync wrote it, `manual` when the sync can't edit the config. */
      status: "added" | "created" | "manual" | "present";
      path: string;
    };

type AstNode = { type: string } & Record<string, unknown>;

type ObjectNode = AstNode & { properties: AstNode[] };

function isObjectNode(node: unknown): node is ObjectNode {
  return (node as AstNode | undefined)?.type === "ObjectExpression";
}

function keyName(property: AstNode) {
  const key = property.key as AstNode | undefined;

  return key?.type === "Identifier" ? key.name : key?.value;
}

function propertyValue(object: ObjectNode, name: string) {
  return object.properties.find(
    (property) =>
      property.type === "ObjectProperty" && keyName(property) === name,
  )?.value as AstNode | undefined;
}

function expressionNode(code: string) {
  return (parseExpression(code) as unknown as { $ast: AstNode }).$ast;
}

function addProperty(object: ObjectNode, name: string, valueCode: string) {
  const wrapper = expressionNode(`({ ${name}: ${valueCode} })`) as ObjectNode;

  object.properties.push(wrapper.properties[0]);
}

function isModuleExports(node: AstNode) {
  const object = node.object as AstNode | undefined;
  const property = node.property as AstNode | undefined;

  return (
    node.type === "MemberExpression" &&
    object?.name === "module" &&
    property?.name === "exports"
  );
}

/** The object literal the module exports, with `module.exports =` or `export default`. */
function exportedObject(program: { body: AstNode[] }) {
  for (const statement of program.body) {
    const declaration = statement.declaration as AstNode | undefined;

    if (
      statement.type === "ExportDefaultDeclaration" &&
      isObjectNode(declaration)
    ) {
      return declaration;
    }

    const expression = statement.expression as AstNode | undefined;

    if (
      expression?.type === "AssignmentExpression" &&
      isModuleExports(expression.left as AstNode) &&
      isObjectNode(expression.right)
    ) {
      return expression.right;
    }
  }
}

/** Whether a rule's `test` is a regular expression that matches TypeScript files. */
function isTypeScriptRule(rule: AstNode) {
  const test = isObjectNode(rule) ? propertyValue(rule, "test") : undefined;

  return (
    test?.type === "RegExpLiteral" &&
    new RegExp(String(test.pattern), String(test.flags)).test("action.ts")
  );
}

/**
 * Adds the TypeScript rule to a webpack config that exports an object literal.
 * @returns The new code, the same code when the config has a rule already, or `undefined` when it can't be edited.
 */
function addTypeScriptRule(code: string) {
  let module: ReturnType<typeof parseModule>;

  try {
    module = parseModule(code);
  } catch {
    return;
  }

  const config = exportedObject(module.$ast as unknown as { body: AstNode[] });

  if (!config) {
    return;
  }

  const moduleOptions = propertyValue(config, "module");

  if (moduleOptions === undefined) {
    addProperty(config, "module", `{ rules: [${TYPESCRIPT_RULE}] }`);
  } else if (isObjectNode(moduleOptions)) {
    const rules = propertyValue(moduleOptions, "rules");

    if (rules === undefined) {
      addProperty(moduleOptions, "rules", `[${TYPESCRIPT_RULE}]`);
    } else if (rules.type === "ArrayExpression") {
      const elements = rules.elements as AstNode[];

      if (elements.some(isTypeScriptRule)) {
        return code;
      }

      elements.push(expressionNode(`(${TYPESCRIPT_RULE})`));
    } else {
      return;
    }
  } else {
    return;
  }

  if (propertyValue(config, "resolve") === undefined) {
    addProperty(config, "resolve", TYPESCRIPT_RESOLVE);
  }

  return generateCode(module).code;
}

/**
 * Makes App Builder's webpack build compile TypeScript actions: creates a webpack config with the
 * TypeScript rule, or adds the rule to the project's config when it exports an object literal.
 *
 * @returns How the build compiles TypeScript, and what the package needs for it.
 */
export async function reconcileWebpack(
  files: ProjectFiles,
  typeScriptActions: boolean,
) {
  if (!typeScriptActions) {
    return { webpack: { status: "not-needed" } satisfies WebpackTypeScript };
  }

  for (const path of WEBPACK_CONFIG_PATHS) {
    // biome-ignore lint/performance/noAwaitInLoops: App Builder uses the first config it finds.
    const code = await files.read(path);

    if (code === undefined) {
      continue;
    }

    const updated = addTypeScriptRule(code);

    if (updated === undefined) {
      return {
        webpack: { path, status: "manual" } satisfies WebpackTypeScript,
      };
    }

    if (updated === code) {
      return {
        webpack: { path, status: "present" } satisfies WebpackTypeScript,
      };
    }

    await files.write(path, updated, { format: true });

    return {
      package: TYPESCRIPT_LOADER_PACKAGE,
      webpack: { path, status: "added" } satisfies WebpackTypeScript,
    };
  }

  await files.write(NEW_WEBPACK_CONFIG_PATH, TYPESCRIPT_WEBPACK_CONFIG, {
    format: true,
  });

  return {
    package: TYPESCRIPT_LOADER_PACKAGE,
    webpack: {
      path: NEW_WEBPACK_CONFIG_PATH,
      status: "created",
    } satisfies WebpackTypeScript,
  };
}
