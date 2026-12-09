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
import {
  formatScopeTree,
  scopeTreeResult,
} from "#lib/business-config/scope-tree";

export default class ConfigScopesList extends BusinessConfigCommand<
  typeof ConfigScopesList
> {
  public static override aliases = ["commerce:app:config:scopes:ls"];

  public static override summary =
    "List the scopes of the app's business configuration";

  public static override description =
    "Reads the scope tree of the app deployed in the project's App Builder workspace and prints each scope under its parent, as the --scope value that names it and its label. The Commerce scopes are there once `aio commerce app config scopes sync` saved them.";

  public static override examples = ["<%= config.bin %> <%= command.id %>"];

  public static override enableJsonFlag = true;
  public static override flags = { ...commerceFlags.json };

  public async run() {
    const client = await this.openBusinessConfig(readWorkspace());
    const scopes = await this.output.spinner(
      "Reading the app's scope tree",
      async () => await client.readScopeTree(),
    );

    for (const line of formatScopeTree(scopes)) {
      this.output.print(line);
    }

    return { scopes: scopes.map(scopeTreeResult) };
  }
}
