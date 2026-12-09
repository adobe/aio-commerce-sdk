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

import { readWorkspace } from "#lib/aio/config";
import { appManagementUrl } from "#lib/app-management";
import {
  openBusinessConfig,
  toBusinessConfigError,
} from "#lib/business-config/api";
import { scopeFlag } from "#lib/business-config/command";
import { findScope } from "#lib/business-config/scopes";
import { toCamsCommandError } from "#lib/command";
import { AppCommand } from "#lib/lifecycle/app-command";

export default class ConfigOpen extends AppCommand<typeof ConfigOpen> {
  public static override enableJsonFlag = false;
  public static override summary =
    "Open the app's configuration in the App Management UI";

  public static override description =
    "Opens the configuration page of the app project's app in the App Management UI of the instance the workspace is associated with, in Experience Cloud, at the scope --scope names, else at the page's default. It opens the browser only on a terminal and always prints the URL.";

  public static override examples = [
    "<%= config.bin %> <%= command.id %>",
    "<%= config.bin %> <%= command.id %> --scope website:base",
  ];

  public static override flags = { scope: scopeFlag };

  protected override readonly project = "required";

  // The app's actions answer with ky's HTTP errors, which the CAMS map would claim.
  protected override mapError = (error: Error) =>
    toBusinessConfigError(error) ??
    toCamsCommandError(error, this.instance?.env);

  public async run() {
    const { extensionId, instance, orgId } = await this.requireAssociation({});
    const query = await this.findScopeQuery();

    await this.openInBrowser(
      appManagementUrl(
        { baseUrl: instance.baseUrl, type: instance.env },
        orgId,
        `configure/${encodeURIComponent(extensionId)}${query}`,
      ),
      `the configuration of this app on ${this.nameInstance(instance)}`,
    );
  }

  /**
   * The query that opens the page at the scope `--scope` names, read from the scope tree of the app
   * deployed in the workspace.
   *
   * @returns The query, or an empty string without `--scope`.
   * @throws A {@link CommandError} `scope-not-found` If the app has no such scope, or
   * `invalid-input` if several scopes match.
   */
  private async findScopeQuery() {
    const selector = this.flags.scope;

    if (selector === undefined) {
      return "";
    }

    const client = await openBusinessConfig(
      readWorkspace(),
      this.diagnostics,
      () => this.readToken(),
    );
    const tree = await this.output.spinner(
      "Reading the app's scope tree",
      async () => await client.readScopeTree(),
    );

    return `?scope=${encodeURIComponent(findScope(tree, selector, this.input).id)}`;
  }
}
