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

// Stands in for the package manager that the first argument names. It appends the command line it
// got, as a JSON line, to the file that PACKAGE_MANAGER_RECORD names, and exits with
// PACKAGE_MANAGER_EXIT_CODE. With PACKAGE_MANAGER_INSTALL_DIR, the `node_modules` folder the tests
// installed the packed lib-app into, it also links that lib-app into the project and writes a
// package.json at the lowest version of its range for every other package the project declares.
const LIB_APP = "@adobe/aio-commerce-lib-app";
const [command, ...args] = process.argv.slice(2);
const {
  PACKAGE_MANAGER_EXIT_CODE = "0",
  PACKAGE_MANAGER_INSTALL_DIR: installDir,
  PACKAGE_MANAGER_RECORD: record,
} = process.env;

appendFileSync(
  record,
  `${JSON.stringify({ args, command, cwd: process.cwd() })}\n`,
);

function packageDir(name) {
  return join(process.cwd(), "node_modules", name);
}

if (installDir) {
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
