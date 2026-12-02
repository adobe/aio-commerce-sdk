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

import { styleText } from "node:util";

import { box } from "@clack/prompts";

import { BaseCommand } from "#base/command";
import { collectInfo } from "#diagnostics/info";
import { isLiveTerminal } from "#output/streams";
import { formatMessage, wrapText } from "#output/style";

/** The report for people on a live terminal: a section per kind of fact, wrapped to fit in a box `columns` wide. */
function formatReport(
  sections: { lines: string[]; title: string }[],
  columns: number,
) {
  const report = sections
    .map(({ lines, title }) => [styleText("bold", title), ...lines].join("\n"))
    .join("\n\n");

  // The 9 columns of clack's box that are not text: the guide line and a space, a border and two
  // spaces on each side, and one column clack may drop to keep the width even.
  return wrapText(formatMessage(report), columns - 9);
}

export default class Info extends BaseCommand<typeof Info> {
  public static override summary =
    "Show facts about the app, its project and the CLI, for someone who helps with a problem.";

  public static override description =
    "Shows the versions of the aio commerce plugins, aio and its plugins, Node and the project's @adobe/aio-commerce-* libraries, the package manager and the OS; the project's root and app config, with its domains and how many items each list has, but no values; the App Builder org, project and workspace ids, and the extension points, packages and action names of the App Builder config, without their settings or inputs; the association with a Commerce instance, the app's status and its latest runs; and a summary of `aio commerce app doctor`. It reports what it can't read instead of failing.";

  public static override enableJsonFlag = true;

  public async run() {
    const { log, stdout } = this.output;
    const { json, sections } = await collectInfo(this.projectRoot, this.config);

    if (!this.jsonEnabled()) {
      if (isLiveTerminal(this.output)) {
        box(formatReport(sections, stdout.columns ?? 80), "", {
          output: stdout,
          rounded: true,
          width: "auto",
        });
      } else {
        for (const { lines, title } of sections) {
          log.step(title);
          log.message(lines.join("\n"));
        }
      }

      if (json.project.appConfigFile) {
        log.info(
          `When you contact support, attach ${json.project.appConfigFile} along with this output.`,
        );
      }
    }

    return json;
  }
}
