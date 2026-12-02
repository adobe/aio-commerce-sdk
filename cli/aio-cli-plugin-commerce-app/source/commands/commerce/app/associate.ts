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

import { createTokenReader } from "#aio/auth";
import { readWorkspace } from "#aio/config";
import { instanceFlags, selectInstance } from "#aio/instance";
import { BaseCommand } from "#base/command";
import { CommandError } from "#base/error";
import { dryRunFlag } from "#base/flags";
import { createInstanceClient } from "#cams/association";
import { value } from "#output/style";

import type { CommerceInstance } from "@aio-commerce-sdk/cams-client";

/** The error of an association that CAMS refused, which the preview and the creation both report. */
function associationRefusedError(code: string, message: string | undefined) {
  if (code === "workspace-already-associated") {
    return new CommandError({
      code,
      hint: "Run `aio commerce app unassociate` first, then associate the app again.",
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
    "Associate the workspace's app with a Commerce instance.";

  public static override description =
    "Links the App Builder workspace of this folder to a Commerce instance through the Commerce App Management Service. The instance is --instance with --instance-env, else the global default that `aio commerce instance use` selects. Exits with 0 when the workspace is already associated with that instance.";

  public static override enableJsonFlag = true;
  public static override flags = {
    "dry-run": dryRunFlag,
    ...instanceFlags,
  };

  public async run() {
    const workspace = readWorkspace();
    const instance = selectInstance(this.flags);
    const client = createInstanceClient(
      workspace,
      instance,
      createTokenReader(),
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

      throw associationRefusedError(preview.reasonCode, preview.message);
    }

    const outcome = await client.createAssociation(params);

    if (outcome.kind === "workspace-already-associated") {
      throw associationRefusedError(outcome.kind, outcome.message);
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
  private reportDryRun(orgId: string, instance: CommerceInstance) {
    this.output.log.info(
      `Org ${value(orgId)}\nInstance ${instance.baseUrl} (${instance.env})\nWould associate the workspace with this instance.`,
    );

    return {
      changes: [{ action: "create", resource: "association" }],
      dryRun: true,
      target: {
        instance: { env: instance.env, url: instance.baseUrl },
        org: orgId,
      },
    };
  }

  private reportAlreadyAssociated(associationId: string | undefined) {
    this.output.log.info(
      "The workspace is already associated with this instance.",
    );
    return { associationId, kind: "already-associated" as const };
  }
}
