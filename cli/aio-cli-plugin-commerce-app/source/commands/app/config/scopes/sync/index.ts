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

import { CommandError, commerceFlags } from "@adobe/aio-cli-lib-commerce";

import { readWorkspace } from "#lib/aio/config";
import {
  BusinessConfigCommand,
  businessConfigFlags,
} from "#lib/business-config/command";
import {
  formatScopeTree,
  scopeTreeResult,
} from "#lib/business-config/scope-tree";

export default class ConfigScopesSync extends BusinessConfigCommand<
  typeof ConfigScopesSync
> {
  public static override summary =
    "Save the websites, stores and store views of the instance as the app's scopes";

  public static override description =
    "Reads the websites, stores and store views of the Commerce instance, through the app deployed in the project's App Builder workspace, and saves them as the app's Commerce scopes, under the `commerce` scope. Run it again after a change of the instance's websites or store views. Prints the scope tree it saved. The instance is --instance, else the one the app project is associated with, else the saved default.";

  public static override examples = [
    "<%= config.bin %> <%= command.id %>",
    "<%= config.bin %> <%= command.id %> --instance <INSTANCE>",
  ];

  public static override enableJsonFlag = true;
  public static override flags = {
    ...commerceFlags.json,
    instance: businessConfigFlags.instance,
  };

  public async run() {
    const workspace = readWorkspace();
    const instance = await this.requireSelectedInstance(this.flags.instance, {
      checkOrg: false,
    });
    const client = await this.openBusinessConfig(workspace);
    const { scopes, synced } = await this.output.spinner(
      `Syncing the scopes of ${this.nameInstance(instance)}`,
      async () => await client.syncCommerceScopes(instance),
    );

    if (!synced) {
      throw new CommandError({
        code: "commerce-scopes-not-synced",
        message:
          "The app couldn't read the instance's scopes and kept the ones it had.",
      });
    }

    this.output.log.success(
      `Synced the scopes of ${this.nameInstance(instance)}.`,
    );

    for (const line of formatScopeTree(scopes)) {
      this.output.print(line);
    }

    return {
      instance: {
        baseUrl: instance.baseUrl,
        name: instance.name,
        type: instance.type,
      },
      outcome: "synced" as const,
      scopes: scopes.map(scopeTreeResult),
    };
  }
}
