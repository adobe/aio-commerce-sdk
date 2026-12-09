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

// Stands in for the package manager the first argument names, as `useFakePackageManager` describes.

import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";

import { minVersion } from "semver";

const LIB_APP = "@adobe/aio-commerce-lib-app";
const LOCK_FILES = {
  bun: "bun.lock",
  npm: "package-lock.json",
  pnpm: "pnpm-lock.yaml",
  yarn: "yarn.lock",
};
const [command, ...args] = process.argv.slice(2);
const {
  PACKAGE_MANAGER_EXIT_CODE = "0",
  PACKAGE_MANAGER_INSTALL_DIR: installDir,
  PACKAGE_MANAGER_MISSING: missing = "",
  PACKAGE_MANAGER_RECORD: record,
  PACKAGE_MANAGER_VERSION: version = "1.0.0",
} = process.env;

// The exit code of a shell that can't find the command.
if (missing.split(",").includes(command)) {
  process.exit(127);
}

appendFileSync(
  record,
  `${JSON.stringify({ args, command, cwd: process.cwd() })}\n`,
);

if (args[0] === "--version") {
  console.log(version);
  process.exit(0);
}

function packageDir(name) {
  return join(process.cwd(), "node_modules", name);
}

if (installDir) {
  if (!existsSync(LOCK_FILES[command])) {
    writeFileSync(LOCK_FILES[command], "");
  }

  if (!existsSync(packageDir(LIB_APP))) {
    mkdirSync(dirname(packageDir(LIB_APP)), { recursive: true });
    symlinkSync(join(installDir, LIB_APP), packageDir(LIB_APP), "junction");
  }

  const { dependencies, devDependencies } = JSON.parse(
    readFileSync("package.json", "utf8"),
  );

  for (const [name, range] of Object.entries({
    ...dependencies,
    ...devDependencies,
  })) {
    if (!existsSync(packageDir(name))) {
      mkdirSync(packageDir(name), { recursive: true });
      writeFileSync(
        join(packageDir(name), "package.json"),
        JSON.stringify({ name, version: minVersion(range)?.version }),
      );
    }
  }
}

process.exitCode = Number(PACKAGE_MANAGER_EXIT_CODE);
