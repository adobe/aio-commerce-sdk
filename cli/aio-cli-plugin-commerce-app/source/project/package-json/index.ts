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

import { join } from "node:path";

import { parseOrThrow } from "@aio-commerce-sdk/common-utils/valibot";
import { readOptionalFile } from "@aio-commerce-sdk/scripting-utils/filesystem/helpers";
import {
  appendCommand,
  getRunScriptCommand,
} from "@aio-commerce-sdk/scripting-utils/project";
import { set } from "es-toolkit/compat";
import * as v from "valibot";

import type { PackageNeeds } from "@adobe/aio-commerce-lib-app/project";
import type { PackageManager } from "@aio-commerce-sdk/scripting-utils/project";

/** The path of the project's `package.json`, relative to the project root. */
export const PACKAGE_JSON_PATH = "package.json";

const PackagesSchema = v.optional(v.record(v.string(), v.string()));

/** The fields of a `package.json` that the plugin reads or changes, with the others as they are. */
export const PackageJsonSchema = v.looseObject({
  dependencies: PackagesSchema,
  devDependencies: PackagesSchema,
  imports: v.optional(v.record(v.string(), v.unknown())),
  scripts: v.optional(v.record(v.string(), v.string())),
  type: v.optional(v.string()),
});

/** A `package.json` whose fields the plugin reads or changes have the right types. */
export type PackageJson = v.InferOutput<typeof PackageJsonSchema>;

/** The fields of a `package.json` that the commands read without changing it. */
const ReadPackageJsonSchema = v.pick(PackageJsonSchema, [
  "dependencies",
  "devDependencies",
  "type",
]);

/**
 * Reads the `package.json` of the project at `root`.
 *
 * @returns Its content, or `undefined` when the project has no `package.json`.
 * @throws If the file isn't JSON, or a field the plugin reads has the wrong type.
 */
export async function readProjectPackageJson(root: string) {
  const path = join(root, PACKAGE_JSON_PATH);
  const content = await readOptionalFile(path);
  return content === undefined
    ? undefined
    : parseOrThrow(
        ReadPackageJsonSchema,
        JSON.parse(content),
        `${path} is invalid.`,
      );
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
  pkg: PackageJson,
  packageManager: PackageManager,
  scripts: PackageNeeds["scripts"] = [],
) {
  for (const script of scripts) {
    pkg.scripts ??= {};
    pkg.scripts[script.name] = script.command;

    if (script.partOf) {
      pkg.scripts[script.partOf] = appendCommand(
        pkg.scripts[script.partOf],
        getRunScriptCommand(packageManager, script.name),
      );
    }
  }
}

/** Adds to `key` each package that neither `dependencies` nor `devDependencies` lists, keeping `key` sorted. */
function declareMissingPackages(
  pkg: PackageJson,
  key: "dependencies" | "devDependencies",
  packages: Record<string, string> = {},
) {
  for (const [name, range] of Object.entries(packages)) {
    const declared =
      Object.hasOwn(pkg.dependencies ?? {}, name) ||
      Object.hasOwn(pkg.devDependencies ?? {}, name);

    if (!declared) {
      pkg[key] = Object.fromEntries(
        Object.entries({ ...pkg[key], [name]: range }).toSorted(
          ([left], [right]) => left.localeCompare(right),
        ),
      );
    }
  }
}

/**
 * Adds to `package.json` what the project needs: the import aliases, the scripts and their place
 * in the chain each one joins, the fields, and the packages it doesn't declare yet.
 */
export function reconcilePackageJson(
  pkg: PackageJson,
  needs: PackageNeeds[],
  packageManager: PackageManager,
) {
  for (const need of needs) {
    if (need.imports) {
      pkg.imports ??= {};
      Object.assign(pkg.imports, need.imports);
    }

    addScripts(pkg, packageManager, need.scripts);
    declareMissingPackages(pkg, "dependencies", need.dependencies);
    declareMissingPackages(pkg, "devDependencies", need.devDependencies);

    for (const { path, value } of need.fields ?? []) {
      set(pkg, path, value);
    }
  }
}
