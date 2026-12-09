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
import {
  getPackageManager,
  ProjectDraft,
} from "@adobe/aio-cli-lib-commerce/project";

import { readWorkspace } from "#lib/aio/config";
import { isSameInstance } from "#lib/aio/instance";
import { readAssociation } from "#lib/associations";
import { BaseCommand, toCommandError } from "#lib/command";
import { ENCRYPTION_KEY_ENV_VAR } from "#lib/encryption";
import { APP_CONFIG_PATH } from "#lib/files";
import { extensionPointFlag } from "#lib/flags";
import { describeProject } from "#lib/project";
import { extensionIncludes } from "#lib/sync/app-config";
import { describeSync, planSync, syncProject } from "#lib/sync/reconcile";

import type { ProjectDescription } from "@adobe/aio-commerce-lib-app/project";

/** The change sync makes in the project's `.aio`: the instance to record, or `null` to clear `recorded`. */
type AioChange =
  | { baseUrl: string; name: string; recorded: string | null }
  | { baseUrl: null; recorded: string };

/** The verb that `--dry-run` uses for each kind of change of a file. */
const FILE_ACTIONS = {
  created: "create",
  deleted: "remove",
  generated: "regenerate",
  updated: "update",
} as const;

/**
 * Describes a change of `.aio`: what happened, what didn't when the change failed, and what
 * `--dry-run` would do.
 */
function describeAioChange(change: AioChange) {
  const { recorded } = change;

  if (change.baseUrl === null) {
    const reason = "this workspace is not associated with a Commerce instance";
    return {
      done: `Cleared ${recorded} from .aio, since ${reason}`,
      failed: `.aio still records ${recorded}, though ${reason}.`,
      planned: `Would clear ${recorded} from .aio, since ${reason}.`,
    };
  }

  const reason = "the instance this workspace is associated with";
  return {
    done: `Recorded ${change.name} in .aio, ${reason}`,
    failed: `.aio doesn't record ${change.name}, ${reason}.`,
    planned: `Would record ${change.name} in .aio, ${reason}.`,
  };
}

export default class Sync extends BaseCommand<typeof Sync> {
  public static override summary =
    "Update the app project's files to what its app.commerce.config needs";

  public static override description =
    "Reads app.commerce.config with the app project's @adobe/aio-commerce-lib-app and updates the generated files, the ext.config.yaml files, app.config.yaml, install.yaml and package.json, keeping what you added to them. Then it installs the packages the config needs, builds a TypeScript app config, creates the encryption key when a config field is a password and the key is missing, and sets the variables that make aio run the hooks as they need, or adds the hooks missing from one the app project sets already. When the workspace is associated with a Commerce instance, it also records that instance in the project's .aio, and when it isn't, it clears the instance from .aio. --extension-point takes an extension point that app.config.yaml lists or app.commerce.config needs. It is safe to run at any time, and the pre-app-build hook runs it on every build, without the .aio step.";

  public static override examples = [
    "<%= config.bin %> <%= command.id %>",
    "<%= config.bin %> <%= command.id %> --dry-run",
    "<%= config.bin %> <%= command.id %> --extension-point commerce/extensibility/1",
  ];

  public static override enableJsonFlag = true;
  public static override hiddenAliases = ["commerce:app:generate"];
  public static override flags = {
    ...commerceFlags.json,
    ...commerceFlags.dryRun,
    "extension-point": extensionPointFlag,
  };

  public async run() {
    const root = this.projectRoot;
    const scope = this.flags["extension-point"];
    const description = await describeProject(root);

    if (scope !== undefined) {
      const listed = await new ProjectDraft(root).editYaml(
        APP_CONFIG_PATH,
        extensionIncludes,
      );
      const declared = new Set([
        ...description.extensions.map(
          ({ extensionPointId }) => extensionPointId,
        ),
        ...listed.map(({ id }) => id),
      ]);

      if (!declared.has(scope)) {
        throw this.input.invalid([
          { allowed: [...declared], input: "extension-point", value: scope },
        ]);
      }
    }

    const aio = await this.findAioChange();

    if (this.flags["dry-run"]) {
      return await this.previewSync(description, aio);
    }

    const synced = await syncProject(root, description, {
      diagnostics: this.diagnostics,
      output: this.output,
      scope,
    });

    const aioReceipt = aio && (await this.changeAio(aio));
    const changes =
      aioReceipt === undefined
        ? synced.changes
        : [...synced.changes, { change: "updated" as const, path: ".aio" }];
    const variables = synced.newEncryptionKey
      ? [...synced.variables, ENCRYPTION_KEY_ENV_VAR]
      : synced.variables;
    const outcome =
      changes.length + synced.installed.length + variables.length > 0
        ? ("synced" as const)
        : ("unchanged" as const);
    const receipt = describeSync(
      synced,
      aioReceipt === undefined ? [] : [aioReceipt],
    );

    if (outcome === "unchanged") {
      this.output.log.info(
        "The app project already matches app.commerce.config.",
      );
    } else if (receipt !== undefined) {
      this.output.log.success(receipt);
    }

    return { changes, installed: synced.installed, outcome, variables };
  }

  /**
   * Prints what sync would change, and returns it as the `--json` document of `--dry-run`.
   *
   * @param description - What the project needs, from its lib-app.
   * @param aio - The change of `.aio`, when sync would make one.
   *
   * @throws A {@link CommandError} If a project file can't take what the project needs, or the
   * existing encryption key is invalid.
   */
  private async previewSync(
    description: ProjectDescription,
    aio: AioChange | undefined,
  ) {
    const root = this.projectRoot;
    const { diagnostics } = this;
    const plan = await planSync(root, description, {
      diagnostics,
      scope: this.flags["extension-point"],
    });
    const packageManager = await getPackageManager(root, { diagnostics });

    return this.preview({
      changes: [
        ...plan.changes.map(({ change, path }) => ({
          action: FILE_ACTIONS[change],
          resource: path,
          summary: `Would ${FILE_ACTIONS[change]} ${path}.`,
        })),
        ...plan.missingPackages.map((name) => ({
          action: "install",
          resource: name,
          summary: `Would install ${name} with ${packageManager.name}.`,
        })),
        ...Object.entries(plan.variables).map(([name, value]) =>
          plan.updatedVariables.includes(name)
            ? {
                action: "update",
                resource: name,
                summary: `Would set ${name}=${value}, which the hooks need.`,
              }
            : {
                action: "add",
                resource: name,
                summary: `Would add ${name}=${value}, which the hooks need.`,
              },
        ),
        ...(plan.needsEncryptionKey
          ? [
              {
                action: "add",
                resource: ENCRYPTION_KEY_ENV_VAR,
                summary: `Would add a new ${ENCRYPTION_KEY_ENV_VAR}.`,
              },
            ]
          : []),
        ...(aio
          ? [
              {
                action: "update",
                resource: ".aio",
                summary: describeAioChange(aio).planned,
              },
            ]
          : []),
      ],
      target: { folder: root, instance: null, org: null },
    });
  }

  /**
   * Works out how `.aio` must change to record the instance the workspace is associated with, or
   * no instance when the workspace has no association. Warns when it can't read the association,
   * and finds no change when no workspace is selected.
   *
   * @returns The change, or `undefined` when `.aio` needs none.
   */
  private async findAioChange() {
    let association: Awaited<ReturnType<typeof readAssociation>>;
    try {
      association = await this.output.spinner(
        "Reading the workspace's association",
        async () =>
          await readAssociation(
            readWorkspace(),
            async () => await this.readToken({ login: false }),
            this.diagnostics,
          ),
      );
    } catch (error) {
      if (
        !(
          error instanceof CommandError &&
          error.code === "workspace-not-selected"
        )
      ) {
        this.output.log.warn(
          `Couldn't check which instance the workspace is associated with: ${toCommandError(error).message}`,
        );
      }

      return;
    }

    const saved = await this.resolveInstanceOrWarn();
    const recorded = saved?.source === "local" ? saved : null;
    const recordedName = recorded && this.nameInstance(recorded);

    if (!association) {
      return recordedName === null
        ? undefined
        : { baseUrl: null, recorded: recordedName };
    }

    const { instance } = association;
    return recorded !== null && isSameInstance(instance, recorded.baseUrl)
      ? undefined
      : {
          baseUrl: instance.baseUrl,
          name: this.nameInstance(instance),
          recorded: recordedName,
        };
  }

  /**
   * Records an instance in `.aio`, or clears it. When the bind hook fails, it warns with the
   * error's message and its next steps instead.
   *
   * @param change - The change to make.
   *
   * @returns What changed, for the receipt, or `undefined` when `.aio` didn't change.
   */
  private async changeAio(change: AioChange) {
    try {
      await this.bindInstance(change.baseUrl);
    } catch (error) {
      const { message, next } = toCommandError(error);
      this.output.log.warn(`${describeAioChange(change).failed} ${message}`);

      for (const step of next) {
        this.output.next(step);
      }

      return;
    }

    return describeAioChange(change).done;
  }
}
