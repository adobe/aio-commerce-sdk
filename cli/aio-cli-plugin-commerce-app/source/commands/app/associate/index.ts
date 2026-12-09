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
import { formatCommand } from "@adobe/aio-cli-lib-commerce/output";
import { Flags } from "@oclif/core";

import {
  formatWorkspace,
  readConsoleWorkspace,
  readWorkspace,
} from "#lib/aio/config";
import { createInstanceClient } from "#lib/cams";
import { BaseCommand, toCommandError } from "#lib/command";
import { instanceFlag } from "#lib/flags";
import { operationCommand } from "#lib/lifecycle/run";

import type { Workspace } from "#lib/aio/config";

const ALREADY_ASSOCIATED =
  "This workspace is already associated with this instance.";

/**
 * Creates the error of an association that CAMS refused.
 *
 * @param code - CAMS's code for the refusal.
 * @param message - CAMS's message, when it sent one.
 * @param appArgs - The flags that name the workspace outside an app project.
 */
function createAssociationRefusedError(
  code: string,
  message: string | undefined,
  appArgs: readonly string[],
) {
  const unassociate = formatCommand(operationCommand("uninstall", [], appArgs));

  if (code === "workspace-already-associated") {
    return new CommandError({
      code,
      hint: `Run \`${unassociate}\` first, then associate the app again.`,
      message:
        message ||
        "The workspace is already associated with another Commerce instance.",
    });
  }

  return new CommandError({
    code,
    hint: "Run `aio commerce app doctor` to check the app.",
    message: message || `The app can't be associated: ${code}.`,
  });
}

export default class Associate extends BaseCommand<typeof Associate> {
  public static override summary =
    "Associate an App Builder workspace with a Commerce instance";

  public static override description =
    "Links an App Builder workspace to a Commerce instance through the Commerce App Management Service. The workspace is the app project's, or outside a project the one --project and --workspace name, else on a terminal the one that aio console workspace select selects. The instance is --instance, else the one the app project is associated with, else the default that aio commerce instance use selects. Exits with 0 when the workspace is already associated with that instance.";

  public static override examples = [
    "<%= config.bin %> <%= command.id %> --instance <INSTANCE>",
    "<%= config.bin %> <%= command.id %> --instance <INSTANCE> --dry-run",
    "<%= config.bin %> <%= command.id %>",
    "<%= config.bin %> <%= command.id %> --project <PROJECT_ID> --workspace <WORKSPACE_ID> --instance <INSTANCE>",
  ];

  public static override enableJsonFlag = true;
  public static override flags = {
    ...commerceFlags.json,
    ...commerceFlags.dryRun,
    instance: instanceFlag,
    project: Flags.string({
      dependsOn: ["workspace"],
      description:
        "The App Builder project id of --workspace. In an app project, it must be the project's.",
      helpValue: "<id>",
    }),
    workspace: Flags.string({
      dependsOn: ["project"],
      description:
        "Associate this App Builder workspace id. In an app project, it must be the project's workspace.",
      helpValue: "<id>",
    }),
  };

  protected override readonly project = "optional";

  public async run() {
    const { log } = this.output;
    const workspace = await this.readTargetWorkspace();
    const appArgs = this.inProject
      ? []
      : ["--workspace", workspace.workspaceId];
    const resolved = await this.resolveInstance(this.flags.instance, {
      checkOrg: true,
    });

    if (!resolved) {
      throw new CommandError({
        code: "missing-input",
        exit: "usage",
        hint: "Pass --instance, or select a default with `aio commerce instance use <instance>`.",
        message: "No Commerce instance to associate with.",
      });
    }

    const instance = { baseUrl: resolved.baseUrl, env: resolved.type };
    const client = createInstanceClient(
      workspace,
      instance,
      async () => await this.readToken(),
      this.diagnostics,
    );
    this.instance = instance;

    const params = {
      projectId: workspace.projectId,
      workspaceId: workspace.workspaceId,
    };
    const target = {
      instance: {
        baseUrl: resolved.baseUrl,
        name: resolved.name,
        type: resolved.type,
      },
      org: workspace.orgId,
      source: resolved.source,
      workspace: { id: workspace.workspaceId, name: workspace.workspaceName },
    };
    const label = this.nameInstance(resolved);
    // People read the instance as messages name it; `--json` keeps the instance's own name.
    const previewAssociation = (
      changes: Parameters<typeof this.preview>[0]["changes"],
    ) => ({
      ...this.preview({
        changes,
        target: {
          ...target,
          instance: {
            ...target.instance,
            name: label === resolved.baseUrl ? undefined : label,
          },
        },
      }),
      target,
    });

    this.printContext({
      ...resolved,
      workspace:
        this.inProject || this.flags.workspace !== undefined
          ? undefined
          : `${formatWorkspace(workspace.workspaceId, workspace.workspaceName)} from the console selection`,
    });

    // A login may print, so it runs before a spinner starts.
    await this.readToken();

    if (this.flags["dry-run"]) {
      const preview = await this.output.spinner(
        `Checking the association with ${this.nameInstance(instance)}`,
        async () => await client.previewAssociation(params),
      );

      if (preview.canAssociate) {
        return previewAssociation([
          {
            action: "create",
            resource: "association",
            summary: "Would associate the workspace with this instance.",
          },
        ]);
      }

      if (preview.reasonCode !== "duplicate-association") {
        throw createAssociationRefusedError(
          preview.reasonCode,
          preview.message,
          appArgs,
        );
      }

      log.info(ALREADY_ASSOCIATED);
      return previewAssociation([]);
    }

    const created = await this.output.spinner(
      `Associating this workspace with ${this.nameInstance(instance)}`,
      async () => await client.createAssociation(params),
    );

    if (created.kind === "workspace-already-associated") {
      throw createAssociationRefusedError(
        created.kind,
        created.message,
        appArgs,
      );
    }

    await this.recordInstance(instance.baseUrl);

    if (created.kind === "duplicate-association") {
      log.info(ALREADY_ASSOCIATED);
      return {
        extensionId: created.existingId,
        outcome: "unchanged" as const,
        target,
      };
    }

    log.success(
      `${this.nameInstance(instance)} is now associated with this workspace.`,
    );
    this.output.receipt(created.association.id, [
      ["Instance", this.nameInstance(instance)],
      ["Association", created.association.id],
    ]);

    return {
      extensionId: created.association.id,
      outcome: "associated" as const,
      target,
    };
  }

  /**
   * The workspace to associate: the app project's, else the one `--project` and `--workspace`
   * name with the organization selected in aio, else the one the console selects. A saved
   * selection is never acted on without a terminal.
   *
   * @throws A {@link CommandError} If the flags name another workspace than the project's, no
   * terminal can confirm the console selection, or no workspace is selected.
   */
  private async readTargetWorkspace() {
    const { project, workspace } = this.flags;

    if (this.inProject) {
      const selected = readWorkspace();

      if (
        workspace !== undefined &&
        (workspace !== selected.workspaceId || project !== selected.projectId)
      ) {
        throw new CommandError({
          code: "workspace-mismatch",
          exit: "usage",
          hint: "Leave out --project and --workspace in the app project, or run the command outside it.",
          message: `The app project's workspace is ${selected.workspaceId} in project ${selected.projectId}, not ${workspace} in project ${project}.`,
        });
      }

      return selected;
    }

    if (project !== undefined && workspace !== undefined) {
      return {
        orgId: await this.readSelectedOrg(),
        projectId: project,
        workspaceId: workspace,
        workspaceName: undefined,
      } satisfies Workspace;
    }

    this.input.require({ project, workspace });
    return readConsoleWorkspace();
  }

  /**
   * Records the associated instance in the app project's `.aio`, which only a project has. It warns
   * instead of failing, since the association exists.
   *
   * @param baseUrl - The instance's base URL.
   */
  private async recordInstance(baseUrl: string) {
    if (!this.inProject) {
      return;
    }

    try {
      await this.bindInstance(baseUrl);
    } catch (error) {
      this.output.log.warn(
        `.aio doesn't record ${this.nameInstance({ baseUrl })}, the instance this workspace is associated with. ${toCommandError(error).message}`,
      );
      this.output.next({
        command: ["aio", "commerce", "app", "sync"],
        label: "Record it",
      });
    }
  }
}
