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

import { formatTree } from "@aio-cli-plugin-commerce/common/output/style";
import { parse as parseYaml } from "yaml";

import type { Check } from "#lib/checks/common";
import type { FileChange } from "#lib/files";

const YAML_FILE = /\.ya?ml$/u;

/** What a file's content means: its parsed value for JSON and YAML, its text for anything else. */
function meaning(path: string, content: string) {
  if (path.endsWith(".json")) {
    return JSON.stringify(JSON.parse(content));
  }

  return YAML_FILE.test(path) ? JSON.stringify(parseYaml(content)) : content;
}

/** Whether a change alters the file's meaning. Content that doesn't parse compares as text. */
function changesMeaning({ after, before, path }: FileChange) {
  if (before === undefined || after === undefined) {
    return before !== after;
  }

  try {
    return meaning(path, before) !== meaning(path, after);
  } catch {
    return before !== after;
  }
}

/**
 * Runs the `drift` check: whether sync would change the meaning of any file.
 *
 * @param changes - The changes a sync would make.
 */
export function checkDrift(changes: FileChange[]) {
  const paths = changes
    .filter((change) => changesMeaning(change))
    .map((change) => change.path);

  if (paths.length === 0) {
    return {
      fixable: false,
      message: "The project's files match what app.commerce.config needs.",
      name: "drift",
      scope: "local",
      status: "pass",
    } satisfies Check;
  }

  return {
    fixable: true,
    message: `Sync would change ${paths.length} file(s):\n${formatTree(paths)}`,
    name: "drift",
    scope: "local",
    status: "fail",
  } satisfies Check;
}
