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

import { Args } from "@oclif/core";

import { appManagementUrl } from "#lib/app-management";
import { BaseCommand } from "#lib/command";

export default class AppsOpen extends BaseCommand<typeof AppsOpen> {
  public static override summary =
    "Open the App Management UI of a Commerce instance";

  public static override description =
    "Opens the App Management UI in Experience Cloud for the instance, where you manage the apps associated with it. The instance is INSTANCE, else the one this folder's .aio selects, else the saved default. It opens the browser only on a terminal and always prints the URL.";

  public static override aliases = ["commerce:instance:apps:manage"];

  public static override examples = [
    "<%= config.bin %> <%= command.id %>",
    "<%= config.bin %> <%= command.id %> <INSTANCE>",
  ];

  public static override args = {
    instance: Args.string({
      description: "The instance's base URL, tenant id or alias.",
    }),
  };

  protected override readonly project = "none";

  public async run() {
    const resolved = await this.requireSelectedInstance(this.args.instance);
    const orgId = resolved.orgId ?? (await this.readSelectedOrg());

    await this.openInBrowser(
      appManagementUrl(resolved, orgId),
      `the App Management UI of ${this.nameInstance(resolved)}`,
    );
  }
}
