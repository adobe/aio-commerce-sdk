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

import {
  CommandError,
  commerceFlags,
  getCliEnv,
} from "@adobe/aio-cli-lib-commerce";
import { EXTENSION_STATUSES } from "@aio-commerce-sdk/cams-client";
import { Args, Flags } from "@oclif/core";
import * as v from "valibot";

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

/** The domains an app can use: the key of its app config, its `--json` word and its label. */
const DOMAINS = [
  { key: "eventing", label: "Eventing", word: "eventing" },
  { key: "webhooks", label: "Webhooks", word: "webhooks" },
  { key: "adminUi", label: "Admin UI", word: "admin-ui" },
  {
    key: "businessConfig",
    label: "Business configuration",
    word: "business-config",
  },
] as const;

/** An app config's section with content: a list or an object that isn't empty. */
const ContentSchema = v.union([
  v.pipe(v.array(v.unknown()), v.minLength(1)),
  v.pipe(
    v.record(v.string(), v.unknown()),
    v.check((section) => Object.keys(section).length > 0),
  ),
]);

/**
 * The Developer Console page of a project, or of one of its workspaces, or `undefined` when CAMS
 * didn't send the ids or aio targets the stage environment, which the links leave out. The org in
 * the URL is the Console's own id, which CAMS keeps in the project, not the IMS org code.
 *
 * @param project - The project as CAMS keeps it.
 * @param workspaceId - The workspace, for its page instead of the project's.
 */
function consoleUrl(
  project: Extension["configuration"]["project"],
  workspaceId?: string,
) {
  const { id, orgId } = project ?? {};
  const page =
    workspaceId === undefined
      ? "overview"
      : `workspaces/${workspaceId}/details`;

  return id === undefined || orgId === undefined || getCliEnv() === "stage"
    ? undefined
    : `https://developer.adobe.com/console/projects/${orgId}/${id}/${page}`;
}

/**
 * A cell linked to `href` where the terminal shows links.
 *
 * @param text - The cell's text.
 * @param href - The URL, or `undefined` for plain text.
 */
function linkCell(text: string, href: string | undefined) {
  return href === undefined ? text : ({ href, text } satisfies Cell);
}

/**
 * An extension as the command reports it.
 *
 * @param extension - The extension, which is the app's association with the instance.
 */
function toApp({
  configuration,
  currentStatus,
  currentVersion,
  id,
  scope,
  title,
}: Extension) {
  const { appConfig, project } = configuration;
  return {
    domains: DOMAINS.filter(({ key }) =>
      v.is(ContentSchema, appConfig?.[key]),
    ).map(({ word }) => word),
    extensionId: id,
    name: title,
    project: { id: project?.id, name: project?.name, title: project?.title },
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
    const extensions = await this.output.spinner(
      `Listing the apps on ${this.nameInstance(resolved)}`,
      async () => await client.getAllExtensions(),
    );
    const { status } = this.flags;
    const listed = extensions
      .filter(
        ({ currentStatus }) =>
          status === undefined ||
          (currentStatus !== null && status.includes(toWord(currentStatus))),
      )
      .toSorted((left, right) => left.title.localeCompare(right.title))
      .map((extension) => ({
        app: toApp(extension),
        project: extension.configuration.project,
      }));
    const apps = listed.map(({ app }) => app);

    this.diagnostics.debug("Filtered the apps", {
      listed: apps.length,
      received: extensions.length,
      status: status ?? null,
    });

    output.table(
      [
        "NAME",
        "EXTENSION ID",
        "STATUS",
        "VERSION",
        "PROJECT",
        "WORKSPACE",
        "WORKSPACE ID",
        "DOMAINS",
      ],
      listed.map(({ app, project }) => [
        app.name,
        app.extensionId,
        statusCell(app.status),
        app.version,
        linkCell(
          project?.title ?? project?.name ?? project?.id ?? "",
          consoleUrl(project),
        ),
        linkCell(app.workspace.name, consoleUrl(project, app.workspace.id)),
        app.workspace.id,
        DOMAINS.filter(({ word }) => app.domains.includes(word))
          .map(({ label }) => label)
          .join(", "),
      ]),
    );

    if (extensions.length === 0) {
      output.log.info(
        `No app is associated with ${this.nameInstance(resolved)}.`,
      );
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
      output.log.info(
        `No app on ${this.nameInstance(resolved)} has these statuses.`,
      );
    }

    return {
      apps,
      instance: { baseUrl: resolved.baseUrl, type: resolved.type },
    };
  }
}
