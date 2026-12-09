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

import { appManagementUrl } from "#lib/app-management";
import { AppCommand } from "#lib/lifecycle/app-command";

export default class ConfigOpen extends AppCommand<typeof ConfigOpen> {
  public static override enableJsonFlag = false;
  public static override summary =
    "Open the app's configuration in the App Management UI";

  public static override description =
    "Opens the configuration page of the app project's app in the App Management UI of the instance the workspace is associated with, in Experience Cloud. It opens the browser only on a terminal and always prints the URL.";

  public static override examples = ["<%= config.bin %> <%= command.id %>"];

  protected override readonly project = "required";

  public async run() {
    const { extensionId, instance, orgId } = await this.requireAssociation({});

    await this.openInBrowser(
      appManagementUrl(
        { baseUrl: instance.baseUrl, type: instance.env },
        orgId,
        `configure/${encodeURIComponent(extensionId)}`,
      ),
      `the configuration of this app on ${this.nameInstance(instance)}`,
    );
  }
}
