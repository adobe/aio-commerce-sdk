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
import { EXTENSION_STATUSES } from "@aio-commerce-sdk/cams-client";
import { Args, Flags } from "@oclif/core";

import { createInstanceClient } from "#lib/cams";
import { BaseCommand } from "#lib/command";

import type { Cell } from "@adobe/aio-cli-lib-commerce/output";
import type { Extension, ExtensionStatus } from "@aio-commerce-sdk/cams-client";

/** A status as `--status` takes it, such as `upgrade-available` for `UPGRADE_AVAILABLE`. */
function toWord(status: string) {
  return status.toLowerCase().replaceAll("_", "-");
}

/** The statuses `--status` takes. */
const STATUS_WORDS = EXTENSION_STATUSES.map(toWord);

/**
 * The cell of a status, colored as `instance list` colors states: installed and upgraded green,
 * failed and partly installed red, running and upgrade available yellow, the rest muted.
 *
 * @param status - The extension's status, or `null` when CAMS sent none.
 */
function statusCell(status: ExtensionStatus | null) {
  switch (status) {
    case "INSTALLED":
    case "UPGRADE_SUCCEEDED": {
      return { text: status, token: "success" } satisfies Cell;
    }

    case "PARTIALLY_INSTALLED":
    case "UPGRADE_FAILED": {
      return { text: status, token: "error" } satisfies Cell;
    }

    case "INSTALLING":
    case "UNINSTALLING":
    case "UPGRADE_AVAILABLE":
    case "UPGRADING": {
      return { text: status, token: "warning" } satisfies Cell;
    }

    case null: {
      return { text: "unknown", token: "muted" } satisfies Cell;
    }

    default: {
      return { text: status, token: "muted" } satisfies Cell;
    }
  }
}

/**
 * An extension as the command reports it.
 *
 * @param extension - The extension, which is the app's association with the instance.
 */
function toApp({ currentStatus, currentVersion, id, scope, title }: Extension) {
  return {
    extensionId: id,
    name: title,
    status: currentStatus,
    version: currentVersion,
    workspace: { id: scope.workspaceId, name: scope.workspaceName },
  };
}

export default class Apps extends BaseCommand<typeof Apps> {
  public static override enableJsonFlag = true;
  public static override summary =
    "List the App Management apps associated with a Commerce instance";

  public static override description =
    "Lists every app associated with the instance in the Commerce App Management Service, sorted by name. The instance is INSTANCE, else the one this folder's .aio selects, else the saved default. The workspace id is what the aio commerce app commands take with --workspace outside an app project.";

  public static override examples = [
    "<%= config.bin %> <%= command.id %>",
    "<%= config.bin %> <%= command.id %> <INSTANCE> --status installed,upgrade-available",
  ];

  public static override args = {
    instance: Args.string({
      description: "The instance's base URL, tenant id or alias.",
    }),
  };

  public static override flags = {
    ...commerceFlags.json,
    status: Flags.string({
      delimiter: ",",
      description: "Show only apps with these statuses, separated by commas.",
      multiple: true,
      options: STATUS_WORDS,
      // A status copied from the output, such as UPGRADE_AVAILABLE, names its word. Any other value
      // stays as typed, so the error names it that way.
      parse: (input) =>
        Promise.resolve(
          STATUS_WORDS.find((word) => word === toWord(input)) ?? input,
        ),
    }),
  };

  protected override readonly project = "none";

  public async run() {
    const { output } = this;
    const selector = this.args.instance;
    const resolved = await this.resolveInstance(selector, { checkOrg: true });

    if (!resolved) {
      throw new CommandError({
        code: "missing-input",
        exit: "usage",
        hint: "No instance is saved for this folder or as the default.",
        message: "Missing <instance>.",
        next: [
          {
            command: ["aio", "commerce", "instance", "list"],
            label: "To see the instances, run",
          },
        ],
      });
    }

    const instance = { baseUrl: resolved.baseUrl, env: resolved.type };
    this.instance = instance;

    if (selector === undefined) {
      this.printContext(resolved);
    }

    const client = createInstanceClient(
      { orgId: await this.readSelectedOrg() },
      instance,
      async () => await this.readToken(),
      this.diagnostics,
    );
    const extensions = await client.getAllExtensions();
    const { status } = this.flags;
    const apps = extensions
      .filter(
        ({ currentStatus }) =>
          status === undefined ||
          (currentStatus !== null && status.includes(toWord(currentStatus))),
      )
      .map(toApp)
      .toSorted((left, right) => left.name.localeCompare(right.name));

    this.diagnostics.debug("Filtered the apps", {
      listed: apps.length,
      received: extensions.length,
      status: status ?? null,
    });

    output.table(
      ["NAME", "STATUS", "VERSION", "WORKSPACE", "WORKSPACE ID"],
      apps.map((app) => [
        app.name,
        statusCell(app.status),
        app.version,
        app.workspace.name,
        app.workspace.id,
      ]),
    );

    if (extensions.length === 0) {
      output.log.info(`No app is associated with ${resolved.baseUrl}.`);
      output.next({
        command: [
          "aio",
          "commerce",
          "app",
          "associate",
          "--instance",
          resolved.baseUrl,
        ],
        label: "To associate one, run",
      });
    } else if (apps.length === 0) {
      output.log.info(`No app on ${resolved.baseUrl} has these statuses.`);
    }

    return {
      apps,
      instance: { baseUrl: resolved.baseUrl, type: resolved.type },
    };
  }
}
