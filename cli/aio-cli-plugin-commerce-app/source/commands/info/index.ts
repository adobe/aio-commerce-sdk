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

import { commerceFlags } from "@adobe/aio-cli-lib-commerce";

import { BaseCommand } from "#lib/command";

import { readFacts, Unreadable } from "./facts";
import { printReport } from "./report";

export default class Info extends BaseCommand<typeof Info> {
  public static override summary =
    "Show facts about the app for a support request";

  public static override description =
    "Shows the versions of aio, its plugins, Node, the package manager, the OS and the app project's @adobe/aio-commerce-* libraries. Then the app's identity, its config without any value, the App Builder organization, project, workspace and extension points, the association, the app's status and latest runs, and a summary of aio commerce app doctor. It reports what it can't read instead of failing and never opens a browser to log in.";

  public static override examples = [
    "<%= config.bin %> <%= command.id %>",
    "<%= config.bin %> <%= command.id %> --json",
  ];

  public static override enableJsonFlag = true;
  public static override flags = commerceFlags.json;

  protected override readonly requiresLibApp = false;

  public async run() {
    const token = this.readToken({ login: false });
    const saved = this.resolveInstance();
    // The reads end before the spinner starts, since nothing else may print while it spins.
    await Promise.allSettled([token, saved]);

    const facts = await this.output.spinner(
      "Reading the project, the workspace and the app's state",
      async () =>
        await readFacts(
          this.projectRoot,
          this.config,
          async () => await token,
          async () => await saved,
          this.diagnostics,
        ),
    );
    const { appConfigFile } = facts.project;

    printReport(facts, this.output);
    this.output.log.info(
      `When you contact support, attach ${appConfigFile instanceof Unreadable ? "the app.commerce.config file" : appConfigFile} along with this output.`,
    );

    return facts;
  }
}
