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
  appendCommand,
  getRunScriptCommand,
} from "@aio-commerce-sdk/scripting-utils/project";
import { isPlainObject } from "es-toolkit";
import { set } from "es-toolkit/compat";

import type { PackageNeeds } from "@adobe/aio-commerce-lib-app/project";
import type { PackageManager } from "@aio-commerce-sdk/scripting-utils/project";

export const PACKAGE_JSON_PATH = "package.json";

type JsonObject = Record<string, unknown>;

/** The object at `key`, created when it is missing or not an object. */
function objectAt(parent: JsonObject, key: string) {
  const current = parent[key];

  if (isPlainObject(current)) {
    return current;
  }

  const created: JsonObject = {};

  parent[key] = created;

  return created;
}

function sortKeys(value: JsonObject) {
  const entries = Object.entries(value).toSorted(([left], [right]) =>
    left.localeCompare(right),
  );

  for (const key of Object.keys(value)) {
    delete value[key];
  }

  Object.assign(value, Object.fromEntries(entries));
}

/** The names of the packages `needs` declares. */
export function neededPackageNames(needs: PackageNeeds[]) {
  return [
    ...new Set(
      needs.flatMap((need) => [
        ...Object.keys(need.dependencies ?? {}),
        ...Object.keys(need.devDependencies ?? {}),
      ]),
    ),
  ];
}

function addScripts(
  pkg: JsonObject,
  packageManager: PackageManager,
  scripts: PackageNeeds["scripts"] = [],
) {
  for (const script of scripts) {
    const map = objectAt(pkg, "scripts");

    map[script.name] = script.command;

    if (script.partOf) {
      const chain = map[script.partOf];

      map[script.partOf] = appendCommand(
        typeof chain === "string" ? chain : undefined,
        getRunScriptCommand(packageManager, script.name),
      );
    }
  }
}

/** Declares the packages `package.json` declares in neither `dependencies` nor `devDependencies`. */
function addPackages(
  pkg: JsonObject,
  key: "dependencies" | "devDependencies",
  packages: Record<string, string> = {},
) {
  for (const [name, range] of Object.entries(packages)) {
    const declared = [pkg.dependencies, pkg.devDependencies].some(
      (map) => isPlainObject(map) && name in map,
    );

    if (!declared) {
      const map = objectAt(pkg, key);

      map[name] = range;

      sortKeys(map);
    }
  }
}

/**
 * Moves `package.json` to what the project needs: the import aliases, the scripts and their place
 * in the `typecheck` chain, the fields, and the packages it doesn't declare yet.
 */
export function reconcilePackageJson(
  pkg: JsonObject,
  needs: PackageNeeds[],
  packageManager: PackageManager,
) {
  for (const need of needs) {
    if (need.imports) {
      Object.assign(objectAt(pkg, "imports"), need.imports);
    }

    addScripts(pkg, packageManager, need.scripts);

    addPackages(pkg, "dependencies", need.dependencies);

    addPackages(pkg, "devDependencies", need.devDependencies);

    for (const { path, value } of need.fields ?? []) {
      set(pkg, path, value);
    }
  }
}
