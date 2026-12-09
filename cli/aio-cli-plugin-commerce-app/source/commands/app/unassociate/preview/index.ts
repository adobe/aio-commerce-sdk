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

export default class UnassociatePreview extends PreviewCommand {
  public static override summary =
    "Preview uninstalling the app before its association is removed";

  public static override description =
    "Asks the app for an uninstallation plan without starting it, and prints the plan's changes and the command that starts it and then removes the association. The app keeps it as its pending plan in place of any earlier one, so an earlier plan id no longer starts. aio commerce app unassociate without --plan makes a new plan instead. Exits with 0 when the workspace is not associated.";

  public static override examples = [
    "<%= config.bin %> <%= command.id %>",
    "<%= config.bin %> <%= command.id %> --json",
  ];

  public async run() {
    const association = await this.findAssociation({
      ...this.flags,
    });

    if (!association) {
      this.logNotAssociated(this.flags);
      return { kind: "already-unassociated" as const };
    }

    const { client, extensionId } = association;
    return await this.reportPreview(
      association,
      "uninstall",
      await this.output.spinner(
        "Planning the uninstallation",
        async () => await client.previewUninstallation({ extensionId }),
      ),
    );
  }
}
