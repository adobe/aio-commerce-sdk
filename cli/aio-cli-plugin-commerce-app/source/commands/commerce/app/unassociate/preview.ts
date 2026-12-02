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

import { readWorkspace } from "#aio/config";
import { associatedInstanceFlag } from "#base/flags";
import { assertAssociatedInstance, findAssociation } from "#cams/association";
import { describeRun, LifecycleCommand, refusalError } from "#cams/lifecycle";

export default class UnassociatePreview extends LifecycleCommand<
  typeof UnassociatePreview
> {
  public static override summary =
    "Preview the uninstallation that unassociating the app runs.";

  public static override description =
    "Asks the app for an uninstallation plan without starting it. `aio commerce app unassociate` runs that plan and then removes the association. Exits with 0 when the workspace is not associated.";

  public static override enableJsonFlag = true;

  public static override flags = { instance: associatedInstanceFlag };

  public async run() {
    const association = await findAssociation(readWorkspace());

    if (!association) {
      this.report("The workspace is not associated with a Commerce instance.");

      return { kind: "already-unassociated" as const };
    }

    assertAssociatedInstance(association, this.flags.instance);

    const outcome = await association.client.previewUninstallation({
      extensionId: association.extensionId,
    });

    switch (outcome.kind) {
      case "planned": {
        this.reportPlan(outcome.preview);

        return outcome;
      }

      case "no-plan": {
        this.report(
          "The app has nothing to uninstall with a plan. `aio commerce app unassociate` uninstalls it without one and removes the association.",
        );

        return outcome;
      }

      case "in-progress": {
        this.report(
          outcome.run
            ? describeRun("uninstall", outcome.run)
            : "Another run is in progress.",
        );

        return outcome;
      }

      default: {
        throw refusalError("uninstall", outcome);
      }
    }
  }
}
