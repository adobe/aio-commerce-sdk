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

import { createTokenReader } from "@aio-cli-plugin-commerce/core/auth";
import { dryRunFlag } from "@aio-cli-plugin-commerce/core/flags";
import { value } from "@aio-cli-plugin-commerce/core/output/style";

import { readWorkspace } from "#lib/aio/config";
import { instanceFlags, selectInstance } from "#lib/aio/instance";
import { createInstanceClient } from "#lib/cams";
import { BaseCommand } from "#lib/command";

import { createAssociationRefusedError } from "./errors";

import type { SelectedInstance } from "#lib/aio/instance";

export default class Associate extends BaseCommand<typeof Associate> {
  public static override summary =
    "Associate the workspace's app with a Commerce instance.";

  public static override description =
    "Links the App Builder workspace of this folder to a Commerce instance through the Commerce App Management Service. The instance is --instance, else the global default that `aio commerce instance use` selects. Exits with 0 when the workspace is already associated with that instance.";

  public static override enableJsonFlag = true;
  public static override flags = {
    ...dryRunFlag,
    ...instanceFlags,
  };

  public async run() {
    const workspace = readWorkspace();
    const instance = selectInstance(this.flags, workspace.orgId);
    const client = createInstanceClient(
      workspace,
      instance,
      createTokenReader(this.promptContext),
    );
    this.instance = instance;

    const params = {
      projectId: workspace.projectId,
      workspaceId: workspace.workspaceId,
    };

    if (this.flags["dry-run"]) {
      const preview = await client.previewAssociation(params);

      if (preview.canAssociate) {
        return this.reportDryRun(workspace.orgId, instance);
      }

      if (preview.reasonCode === "duplicate-association") {
        return this.reportAlreadyAssociated(preview.existingAssociationId);
      }

      throw createAssociationRefusedError(preview.reasonCode, preview.message);
    }

    const outcome = await client.createAssociation(params);

    if (outcome.kind === "workspace-already-associated") {
      throw createAssociationRefusedError(outcome.kind, outcome.message);
    }

    if (outcome.kind === "duplicate-association") {
      return this.reportAlreadyAssociated(outcome.existingId);
    }

    this.output.log.success(
      `Associated the workspace with ${instance.baseUrl}. The association is ${value(outcome.association.id)}.`,
    );

    return outcome;
  }

  /** Prints what the association would change and returns the `--json` document of a dry-run. */
  private reportDryRun(orgId: string, instance: SelectedInstance) {
    const { baseUrl: url, ...facts } = instance;
    const tenant =
      instance.env === "saas" ? `, tenant ${value(instance.tenantId)}` : "";
    this.output.log.info(
      `Org ${value(orgId)}\nInstance ${url} (${instance.env}${tenant})\nWould associate the workspace with this instance.`,
    );

    return {
      changes: [{ action: "create", resource: "association" }],
      dryRun: true,
      target: { instance: { url, ...facts }, org: orgId },
    };
  }

  /** Reports a workspace already associated with this instance as the command's result. */
  private reportAlreadyAssociated(associationId: string | undefined) {
    this.output.log.info(
      "The workspace is already associated with this instance.",
    );
    return { associationId, kind: "already-associated" as const };
  }
}
