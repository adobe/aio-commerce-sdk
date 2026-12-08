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
import { instanceFlags, SOURCES } from "#lib/aio/instance";
import { createInstanceClient } from "#lib/cams";
import { BaseCommand, toCommandError } from "#lib/command";

import { createAssociationRefusedError } from "./errors";
import { requireInstance } from "./instance";

const ALREADY_ASSOCIATED =
  "This workspace is already associated with this instance.";

export default class Associate extends BaseCommand<typeof Associate> {
  public static override summary =
    "Associate the app project's App Builder workspace with a Commerce instance";

  public static override description =
    "Links the App Builder workspace of this folder to a Commerce instance through the Commerce App Management Service. The instance is --instance, else the one the app project is associated with, else the default that aio commerce instance use selects. Exits with 0 when the workspace is already associated with that instance.";

  public static override examples = [
    "<%= config.bin %> <%= command.id %> --instance <INSTANCE>",
    "<%= config.bin %> <%= command.id %> --instance <INSTANCE> --dry-run",
    "<%= config.bin %> <%= command.id %>",
  ];

  public static override enableJsonFlag = true;
  public static override flags = {
    ...commerceFlags.json,
    ...commerceFlags.dryRun,
    ...instanceFlags,
  };

  public async run() {
    const { log } = this.output;
    const workspace = readWorkspace();
    const resolved = requireInstance(
      await this.resolveInstance(this.flags.instance),
    );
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
        id: resolved.type === "saas" ? resolved.tenantId : null,
        name: null,
        type: resolved.type,
      },
      org: workspace.orgId,
      source: resolved.source,
    };

    this.output.context([
      ["Instance", `${resolved.baseUrl} (${SOURCES[resolved.source]})`],
    ]);

    if (this.flags["dry-run"]) {
      const preview = await client.previewAssociation(params);

      if (preview.canAssociate) {
        return this.preview({
          changes: [
            {
              action: "create",
              resource: "association",
              summary: "Would associate the workspace with this instance.",
            },
          ],
          target,
        });
      }

      if (preview.reasonCode !== "duplicate-association") {
        throw createAssociationRefusedError(
          preview.reasonCode,
          preview.message,
        );
      }

      log.info(ALREADY_ASSOCIATED);
      return {
        associationId: preview.existingAssociationId,
        outcome: "unchanged" as const,
        target,
      };
    }

    const created = await client.createAssociation(params);

    if (created.kind === "workspace-already-associated") {
      throw createAssociationRefusedError(created.kind, created.message);
    }

    try {
      await this.bindInstance(instance.baseUrl);
    } catch (error) {
      log.warn(
        `.aio doesn't record ${instance.baseUrl}, the instance this workspace is associated with. ${toCommandError(error).message} Run \`aio commerce app sync\` to record it.`,
      );
    }

    if (created.kind === "duplicate-association") {
      log.info(ALREADY_ASSOCIATED);
      return {
        associationId: created.existingId,
        outcome: "unchanged" as const,
        target,
      };
    }

    log.success(`${instance.baseUrl} is now associated with this workspace.`);
    this.output.receipt(created.association.id, [
      ["Instance", instance.baseUrl],
      ["Association", created.association.id],
    ]);

    return {
      associationId: created.association.id,
      outcome: "associated" as const,
      target,
    };
  }
}
