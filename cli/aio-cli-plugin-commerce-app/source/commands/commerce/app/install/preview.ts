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
import { requireAssociation } from "#cams/association";
import {
  confirmInstalled,
  describeRun,
  LifecycleCommand,
  refusalError,
} from "#cams/lifecycle";

export default class InstallPreview extends LifecycleCommand<
  typeof InstallPreview
> {
  public static override summary = "Preview the installation of the app.";

  public static override description =
    "Asks the app for an installation plan without starting it. The app keeps the plan as its pending plan, which `aio commerce app install` starts.";

  public static override enableJsonFlag = true;

  public static override flags = { instance: associatedInstanceFlag };

  public async run() {
    const association = await requireAssociation(
      readWorkspace(),
      this.flags.instance,
    );

    const outcome = await association.client.previewInstallation({
      extensionId: association.extensionId,
    });

    switch (outcome.kind) {
      case "planned": {
        this.reportPlan(outcome.preview);

        return outcome;
      }

      case "validated":
      case "no-plan": {
        this.report(
          "The app has no installation plan. `aio commerce app install` installs it without one.",
        );

        return outcome;
      }

      case "already-current": {
        this.report("The app is already installed.");

        return outcome;
      }

      case "not-installable": {
        const installed = await confirmInstalled(association, outcome);

        this.report("The app is already installed.");

        return installed;
      }

      case "in-progress": {
        this.report(
          outcome.run
            ? describeRun("install", outcome.run)
            : "Another run is in progress.",
        );

        return outcome;
      }

      default: {
        throw refusalError("install", outcome);
      }
    }
  }
}
