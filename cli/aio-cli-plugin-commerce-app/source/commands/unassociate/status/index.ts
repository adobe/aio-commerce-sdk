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
import { OUTCOMES } from "#lib/lifecycle/outcome";
import { RunStatusCommand } from "#lib/lifecycle/status-command";

export default class UnassociateStatus extends RunStatusCommand {
  public static override summary =
    "Show the uninstallation run that unassociate started";

  public static override description =
    "Shows RUN-ID, else the newest uninstallation run, without waiting. Reading a run also saves its progress in the Commerce App Management Service. With --follow, it reads the run until it ends and exits with 1 when the run failed. Once the association is removed there is no run to read, and the command reports the workspace as unassociated with exit code 0.";

  public static override examples = [
    "<%= config.bin %> <%= command.id %>",
    "<%= config.bin %> <%= command.id %> <RUN-ID> --follow",
  ];

  public async run() {
    const association = await this.findAssociation({
      instance: this.flags.instance,
    });

    if (!association) {
      this.output.log.info(NOT_ASSOCIATED_MESSAGE);
      return { outcome: OUTCOMES["already-unassociated"] };
    }

    return await this.showRun(association, "uninstall");
  }
}
