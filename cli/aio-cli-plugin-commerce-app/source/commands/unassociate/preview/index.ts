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

import { NOT_ASSOCIATED_MESSAGE } from "#lib/cams";
import { PreviewCommand } from "#lib/lifecycle/preview-command";

export default class UnassociatePreview extends PreviewCommand {
  public static override summary =
    "Preview the uninstallation that unassociating the app runs.";

  public static override description =
    "Asks the app for an uninstallation plan without starting it. `aio commerce app unassociate` runs that plan and then removes the association. Exits with 0 when the workspace is not associated.";

  public async run() {
    const association = await this.findAssociation({
      instance: this.flags.instance,
    });

    if (!association) {
      this.output.log.info(NOT_ASSOCIATED_MESSAGE);
      return { kind: "already-unassociated" as const };
    }

    const { client, extensionId } = association;
    return await this.reportPreview(
      association,
      "uninstall",
      await client.previewUninstallation({ extensionId }),
    );
  }
}
