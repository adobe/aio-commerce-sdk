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
import { instanceFlag } from "#lib/flags";

export default class AppsConfigure extends BaseCommand<typeof AppsConfigure> {
  public static override summary =
    "Open the configuration of an app in the App Management UI";

  public static override description =
    "Opens the configuration page of the app with this extension id in the App Management UI of the instance, in Experience Cloud. The instance is --instance, else the one this folder's .aio selects, else the saved default. It opens the browser only on a terminal and always prints the URL.";

  public static override examples = [
    "<%= config.bin %> <%= command.id %> <EXTENSION_ID>",
    "<%= config.bin %> <%= command.id %> <EXTENSION_ID> --instance <INSTANCE>",
  ];

  public static override args = {
    "extension-id": Args.string({
      description:
        "The app's App Management extension id, as aio commerce instance apps lists it.",
      required: true,
    }),
  };

  public static override flags = { instance: instanceFlag };

  protected override readonly project = "none";

  public async run() {
    const extensionId = this.args["extension-id"];
    const resolved = await this.requireSelectedInstance(this.flags.instance);
    const orgId = resolved.orgId ?? (await this.readSelectedOrg());

    await this.openInBrowser(
      appManagementUrl(
        resolved,
        orgId,
        `configure/${encodeURIComponent(extensionId)}`,
      ),
      `the configuration of extension ${extensionId} on ${this.nameInstance(resolved)}`,
    );
  }
}
