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

import { PreviewCommand } from "#lib/lifecycle/preview-command";

export default class UpgradePreview extends PreviewCommand {
  public static override summary = "Preview the upgrade of the app";
  public static override description =
    "Asks the app for an upgrade plan to the deployed version without starting it, and prints the plan's changes and the command that starts it. The app keeps it as its pending plan in place of any earlier one, so an earlier plan id no longer starts, and the Commerce App Management Service records that an upgrade is available. aio commerce app upgrade without --plan makes a new plan instead.";

  public static override examples = [
    "<%= config.bin %> <%= command.id %>",
    "<%= config.bin %> <%= command.id %> --json",
  ];

  public async run() {
    const association = await this.requireAssociation(this.flags);
    const { client, extensionId } = association;
    return await this.reportPreview(
      association,
      "upgrade",
      await this.output.spinner(
        "Planning the upgrade",
        async () => await client.previewUpgrade({ extensionId }),
      ),
    );
  }
}
