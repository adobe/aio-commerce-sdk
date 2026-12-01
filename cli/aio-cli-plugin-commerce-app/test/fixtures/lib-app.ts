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

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import type { ProjectDescription } from "@adobe/aio-commerce-lib-app/project";

/** The app config the fake lib-app reads from any project. */
export const APP_CONFIG = {
  metadata: {
    description: "An app.",
    displayName: "My App",
    id: "my-app",
    version: "1.0.0",
  },
};

/** The domain defaults the fake lib-app offers to `init`. */
const DOMAIN_DEFAULTS = {
  "eventing.commerce": {
    label: "Commerce Events",
    value: [{ events: [], provider: { label: "Provider" } }],
  },
  webhooks: {
    label: "Webhooks",
    value: [{ label: "Webhook", webhook: { method: "plugin.method" } }],
  },
};

/** A description with nothing to do. */
export const EMPTY_DESCRIPTION: ProjectDescription = {
  actionReferences: [],
  after: { encryptionKey: false },
  extensions: [],
  files: { generated: {}, obsolete: [], scaffolds: [] },
  obsoleteHookCommands: [],
  package: {},
  typeScriptActions: false,
};

type FakeLibAppOptions = {
  /** The version in its `package.json`. */
  version?: string;

  /** Whether it has the `./project` entry point. */
  project?: boolean;

  /** What `describeProject` returns. */
  description?: Partial<ProjectDescription>;

  /** The message of the validation error that reading the app config throws. */
  invalidConfig?: string;

  /** What reading the app config returns, instead of {@link APP_CONFIG}. */
  config?: object;

  /** Whether the app config module has named exports. */
  hasNamedExports?: boolean;
};

const CONFIG_MODULE = `
const { existsSync } = require("node:fs");
const { join } = require("node:path");

const NAMES = ["app.commerce.config.js", "app.commerce.config.cjs", "app.commerce.config.mjs", "app.commerce.config.ts", "app.commerce.config.mts", "app.commerce.config.cts"];

class CommerceSdkValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = "CommerceSdkValidationError";
  }

  display() {
    return "Invalid commerce app config\\n└── metadata.id: Invalid id";
  }
}

exports.COMMERCE_APP_CONFIG_DOMAIN_DEFAULTS = DOMAIN_DEFAULTS;
exports.COMMERCE_APP_CONFIG_DOMAINS = ["metadata", ...Object.keys(DOMAIN_DEFAULTS)];
exports.resolveCommerceAppConfig = async (cwd) => {
  const name = NAMES.find((candidate) => existsSync(join(cwd, candidate)));
  return name ? join(cwd, name) : null;
};
exports.hasNamedCommerceAppConfigExports = async () => HAS_NAMED_EXPORTS;
exports.validateCommerceAppConfig = (config) => {
  if (INVALID_CONFIG) {
    throw new CommerceSdkValidationError(INVALID_CONFIG);
  }

  return config;
};
exports.parseCommerceAppConfig = async () => exports.validateCommerceAppConfig(APP_CONFIG);
`;

const LIB_CONFIG_MODULE = `
const { randomBytes } = require("node:crypto");

exports.generateEncryptionKey = () => randomBytes(32).toString("hex");
exports.validateEncryptionKey = (key) => {
  if (!/^[0-9a-f]{64}$/iu.test(key)) {
    throw new Error("The key must be 64 hex characters.");
  }
};
`;

function writePackage(dir: string, files: Record<string, string>) {
  mkdirSync(dir, { recursive: true });
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(join(dir, name), content);
  }
}

/**
 * Installs a fake `@adobe/aio-commerce-lib-app`, and the `@adobe/aio-commerce-lib-config` it
 * depends on, in the project's `node_modules`. The plugin loads both from the project, as it loads
 * whatever version the project installed. It writes synchronously, as a package manager process
 * that the tests replace would.
 */
export function installLibApp(
  projectDir: string,
  options: FakeLibAppOptions = {},
) {
  const { project = true, version = "2.3.0" } = options;
  const description = { ...EMPTY_DESCRIPTION, ...options.description };
  const modules = join(projectDir, "node_modules", "@adobe");

  writePackage(join(modules, "aio-commerce-lib-app"), {
    "config.cjs": [
      `const APP_CONFIG = ${JSON.stringify(options.config ?? APP_CONFIG)};`,
      `const DOMAIN_DEFAULTS = ${JSON.stringify(DOMAIN_DEFAULTS)};`,
      `const HAS_NAMED_EXPORTS = ${options.hasNamedExports ?? false};`,
      `const INVALID_CONFIG = ${JSON.stringify(options.invalidConfig ?? null)};`,
      CONFIG_MODULE,
    ].join("\n"),
    "package.json": JSON.stringify({
      exports: {
        "./config": "./config.cjs",
        "./package.json": "./package.json",
        ...(project && { "./project": "./project.cjs" }),
      },
      name: "@adobe/aio-commerce-lib-app",
      version,
    }),
    "project.cjs": `exports.describeProject = () => (${JSON.stringify(description)});\n`,
  });

  writePackage(join(modules, "aio-commerce-lib-config"), {
    "index.cjs": LIB_CONFIG_MODULE,
    "package.json": JSON.stringify({
      main: "./index.cjs",
      name: "@adobe/aio-commerce-lib-config",
      version: "1.9.0",
    }),
  });
}
