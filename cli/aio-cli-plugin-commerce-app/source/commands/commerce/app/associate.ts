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

import { COMMERCE_ENVS } from "@adobe/aio-commerce-lib-core/commerce";
import { Flags } from "@oclif/core";

import { readDefaultInstance, readWorkspace } from "#aio/config";
import { BaseCommand } from "#base/command";
import { CommandError, ExitCode } from "#base/error";
import { dryRunFlag } from "#base/flags";
import { createCamsClients, normalizeBaseUrl } from "#cams/association";
import { value } from "#output/style";

import type {
  AssociationPreview,
  CommerceInstance,
} from "@aio-commerce-sdk/cams-client";

const UNASSOCIATE_HINT =
  "Run `aio commerce app unassociate` first, then associate the app again.";

export default class Associate extends BaseCommand<typeof Associate> {
  public static override summary =
    "Associate the workspace's app with a Commerce instance.";

  public static override description =
    "Links the App Builder workspace of this folder to a Commerce instance through the Commerce App Management Service. The instance is --instance with --instance-env, else the global default that `aio commerce instance use` selects. Exits with 0 when the workspace is already associated with that instance.";

  public static override enableJsonFlag = true;

  public static override flags = {
    "dry-run": dryRunFlag,
    instance: Flags.url({
      dependsOn: ["instance-env"],
      description: "Base URL of the Commerce instance.",
      helpValue: "<base-url>",
    }),
    "instance-env": Flags.option({
      dependsOn: ["instance"],
      description: "Deployment type of the instance that --instance names.",
      options: COMMERCE_ENVS,
    })(),
  };

  public async run() {
    const workspace = readWorkspace();
    const instance = this.selectInstance();
    const client = createCamsClients(workspace).forInstance(instance);

    const params = {
      projectId: workspace.projectId,
      workspaceId: workspace.workspaceId,
    };

    if (this.flags["dry-run"]) {
      const preview = await client.previewAssociation(params);

      if (!preview.canAssociate) {
        return this.alreadyAssociatedOrFail(preview);
      }

      return this.reportDryRun(workspace.orgId, instance);
    }

    const outcome = await client.createAssociation(params);

    if (outcome.kind === "workspace-already-associated") {
      throw new CommandError({
        code: { passthrough: outcome.kind },
        hint: UNASSOCIATE_HINT,
        message:
          outcome.message ||
          "The workspace is already associated with another Commerce instance.",
      });
    }

    if (outcome.kind === "duplicate-association") {
      return this.reportAlreadyAssociated(outcome.existingId);
    }

    this.report(
      `Associated the workspace with ${instance.baseUrl}. The association is ${value(outcome.association.id)}.`,
      "success",
    );

    return outcome;
  }

  /**
   * The instance to associate with: `--instance`, else the global default.
   * @throws A {@link CommandError} If there is neither.
   */
  private selectInstance() {
    const { instance, "instance-env": env } = this.flags;

    if (instance && env) {
      return {
        baseUrl: normalizeBaseUrl(instance.href),
        env,
      } satisfies CommerceInstance;
    }

    const defaultInstance = readDefaultInstance();

    if (!defaultInstance) {
      throw new CommandError({
        code: "missing-input",
        exitCode: ExitCode.Usage,
        hint: "Pass --instance and --instance-env, or select a default with `aio commerce instance use`.",
        message: "No Commerce instance to associate with.",
      });
    }

    return defaultInstance;
  }

  private alreadyAssociatedOrFail(
    preview: Exclude<AssociationPreview, { canAssociate: true }>,
  ) {
    if (preview.reasonCode === "duplicate-association") {
      return this.reportAlreadyAssociated(preview.existingAssociationId);
    }

    throw new CommandError({
      code: { passthrough: preview.reasonCode },
      hint:
        preview.reasonCode === "workspace-already-associated"
          ? UNASSOCIATE_HINT
          : "Run `aio commerce app doctor` to check the app.",
      message: preview.message
        ? preview.message
        : `The app can't be associated: ${preview.reasonCode}.`,
    });
  }

  /** Prints what the association would change and returns the `--json` document of a dry-run. */
  private reportDryRun(orgId: string, instance: CommerceInstance) {
    this.report(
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
    this.report("The workspace is already associated with this instance.");

    return { associationId, kind: "already-associated" as const };
  }
}
