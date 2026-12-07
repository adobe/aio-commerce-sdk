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

import { isDeepStrictEqual } from "node:util";

import { formatList } from "@adobe/aio-cli-lib-commerce/output";
import { ProjectDraft } from "@adobe/aio-cli-lib-commerce/project";
import { parse as parseYaml } from "yaml";

import type { Check } from "#lib/checks/common";

const YAML_FILE = /\.ya?ml$/u;

/** What a file's content means: its parsed value for JSON and YAML, its text for anything else. */
function meaning(path: string, content: string): unknown {
  if (path.endsWith(".json")) {
    return JSON.parse(content);
  }

  return YAML_FILE.test(path) ? parseYaml(content) : content;
}

/**
 * Whether the draft changes a file's meaning from what is on disk. Content that doesn't parse
 * compares as text.
 *
 * @param disk - A draft without changes, which reads the files as they are on disk.
 * @param files - The draft with the changes.
 * @param path - The file.
 */
async function changesMeaning(
  disk: ProjectDraft,
  files: ProjectDraft,
  path: string,
) {
  if (path === "package.json") {
    return !isDeepStrictEqual(
      await disk.readPackageJson(),
      await files.readPackageJson(),
    );
  }

  const [before, after] = await Promise.all([
    disk.read(path),
    files.read(path),
  ]);

  if (before === undefined || after === undefined) {
    return before !== after;
  }

  try {
    return !isDeepStrictEqual(meaning(path, before), meaning(path, after));
  } catch {
    return before !== after;
  }
}

/**
 * Runs the `drift` check: whether sync would change the meaning of any file.
 *
 * @param files - The draft with the changes a sync would make.
 */
export async function checkDrift(files: ProjectDraft) {
  const disk = new ProjectDraft(files.root);
  const changes = files.changes();
  const changed = await Promise.all(
    changes.map(async ({ path }) => await changesMeaning(disk, files, path)),
  );
  const paths = changes
    .filter((_, index) => changed[index])
    .map(({ path }) => path);

  if (paths.length === 0) {
    return {
      fixable: false,
      message: "The project's files match what app.commerce.config needs.",
      name: "drift",
      scope: "local",
      status: "passed",
    } satisfies Check;
  }

  return {
    files: paths,
    fixable: true,
    message: `Sync would change these files:\n${formatList(paths)}`,
    name: "drift",
    scope: "local",
    status: "failed",
  } satisfies Check;
}
