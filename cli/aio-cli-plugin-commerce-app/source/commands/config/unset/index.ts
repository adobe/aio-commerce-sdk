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
import { Args } from "@oclif/core";

import {
  BusinessConfigCommand,
  businessConfigFlags,
  previewTarget,
} from "#lib/business-config/command";
import { describeScope, scopeResult } from "#lib/business-config/scopes";

export default class ConfigUnset extends BusinessConfigCommand<
  typeof ConfigUnset
> {
  public static override summary =
    "Remove a scope's own value of the app's business configuration";

  public static override description =
    "Removes the value saved at the scope, global by default, in the app deployed in the project's App Builder workspace, so that the scope inherits the value of its parent scope, or the field's default. Asks before it removes the value unless --yes is given. Exits with 0 and changes nothing when the scope has no value of its own. The instance's type, saas or paas, picks the fields; the instance is --instance, else the one the app project is associated with, else the saved default.";

  public static override examples = [
    "<%= config.bin %> <%= command.id %> <KEY> --scope <SCOPE>",
    "<%= config.bin %> <%= command.id %> <KEY> --scope <SCOPE> --yes",
  ];

  public static override args = {
    key: Args.string({ description: "The field's name.", required: true }),
  };

  public static override enableJsonFlag = true;
  public static override flags = {
    ...commerceFlags.json,
    ...commerceFlags.dryRun,
    ...commerceFlags.yes,
    ...businessConfigFlags,
  };

  public async run() {
    const config = await this.readBusinessConfig(this.flags);
    const { scope, workspace } = config;
    const { key } = this.args;
    const { value } = this.findField(config, key);
    const { rows, target } = previewTarget(workspace, scope);
    const result = { name: key, scope: scopeResult(scope) };

    if (
      value?.origin.code !== scope.code ||
      value.origin.level !== scope.level
    ) {
      this.output.log.info(
        `${key} has no value of its own at ${describeScope(scope)}.`,
      );

      return this.flags["dry-run"]
        ? this.preview({ changes: [], target })
        : { ...result, outcome: "unchanged" as const };
    }

    if (this.flags["dry-run"]) {
      return this.preview({
        changes: [
          {
            action: "unset",
            id: key,
            resource: "config-value",
            rows,
            summary: `Would unset ${key} at ${describeScope(scope)}.`,
          },
        ],
        target,
      });
    }

    await this.confirm({
      action: `unset ${key} at`,
      effects: [
        "The scope then inherits the value of its parent scope, or the field's default.",
      ],
      target: describeScope(scope),
    });
    await this.output.spinner(`Unsetting ${key}`, async () => {
      await config.client.writeConfig(scope.id, [{ name: key, value: null }]);
    });
    this.output.log.success(`Unset ${key} at ${describeScope(scope)}.`);

    return { ...result, outcome: "unset" as const };
  }
}
