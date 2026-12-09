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

import { readWorkspace } from "#lib/aio/config";
import { BusinessConfigCommand } from "#lib/business-config/command";
import { countCommerceScopes } from "#lib/business-config/scope-tree";

export default class ConfigScopesUnsync extends BusinessConfigCommand<
  typeof ConfigScopesUnsync
> {
  public static override summary =
    "Remove the Commerce scopes from the app's scope tree";

  public static override description =
    "Removes the scopes that `aio commerce app config scopes sync` saved from the scope tree of the app deployed in the project's App Builder workspace. Asks before it removes them unless --yes is given. Exits with 0 and changes nothing when the tree has no Commerce scopes.";

  public static override examples = [
    "<%= config.bin %> <%= command.id %>",
    "<%= config.bin %> <%= command.id %> --dry-run",
  ];

  public static override enableJsonFlag = true;
  public static override flags = {
    ...commerceFlags.json,
    ...commerceFlags.dryRun,
    ...commerceFlags.yes,
  };

  public async run() {
    const workspace = readWorkspace();
    const client = await this.openBusinessConfig(workspace);
    const scopes = await this.output.spinner(
      "Reading the app's scope tree",
      async () => await client.readScopeTree(),
    );
    const count = countCommerceScopes(scopes);
    const workspaceName = workspace.workspaceName ?? workspace.workspaceId;
    const target = {
      instance: null,
      org: workspace.orgId,
      workspace: { id: workspace.workspaceId, name: workspace.workspaceName },
    };

    if (count === 0) {
      this.output.log.info("The app's scope tree has no Commerce scopes.");

      return this.flags["dry-run"]
        ? this.preview({ changes: [], target })
        : { outcome: "unchanged" as const };
    }

    if (this.flags["dry-run"]) {
      return this.preview({
        changes: [
          {
            action: "unsync",
            id: "commerce",
            resource: "scope",
            rows: [
              ["Workspace", workspaceName],
              ["Scopes", String(count)],
            ],
            summary: `Would remove ${count} Commerce scopes from the app's scope tree.`,
          },
        ],
        target,
      });
    }

    await this.confirm({
      action: "remove the Commerce scopes from",
      effects: [
        "The app stops offering them as scopes until they are synced again.",
      ],
      target: workspaceName,
    });
    await this.output.spinner("Removing the Commerce scopes", async () => {
      await client.unsyncCommerceScopes();
    });
    this.output.log.success(
      "Removed the Commerce scopes from the app's scope tree.",
    );

    return { outcome: "unsynced" as const };
  }
}
