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

import { CommandError } from "@adobe/aio-cli-lib-commerce";
import { HTTP_NOT_FOUND } from "@adobe/aio-commerce-lib-core/responses";
import { CamsClientError } from "@aio-commerce-sdk/cams-client";

import {
  formatWorkspace,
  readConsoleWorkspace,
  readWorkspace,
} from "#lib/aio/config";
import { assertSameInstance, isSameInstance } from "#lib/aio/instance";
import { readAssociation, readAssociationById } from "#lib/associations";
import { ASSOCIATE_HINT, CAMS_NAME, NOT_ASSOCIATED_MESSAGE } from "#lib/cams";
import { BaseCommand } from "#lib/command";

import type { Diagnostics } from "@adobe/aio-cli-lib-commerce";
import type { CommerceInstance } from "@aio-commerce-sdk/cams-client";
import type { Command } from "@oclif/core";
import type { Workspace } from "#lib/aio/config";
import type { ResolvedInstance } from "#lib/aio/instance";
import type { Association } from "#lib/cams";

/** What `--instance`, `--workspace` and `--extension` name, which pick the app a command acts on. */
export type AppOptions = {
  extension?: string;
  instance?: string;
  workspace?: string;
};

/**
 * Reads the association that `--extension` names on the instance, as {@link readAssociationById}
 * does, reporting CAMS's 404 as `extension-not-found`.
 *
 * @param read - What {@link readAssociationById} takes, and the instance as messages name it.
 *
 * @throws A {@link CommandError} `extension-not-found` If the instance has no such extension.
 */
async function readExtension({
  diagnostics,
  extensionId,
  getToken,
  instance,
  instanceName,
  orgId,
}: {
  diagnostics: Diagnostics;
  extensionId: string;
  getToken: () => Promise<string>;
  instance: CommerceInstance;
  instanceName: string;
  orgId: string;
}) {
  try {
    return await readAssociationById(
      extensionId,
      orgId,
      instance,
      getToken,
      diagnostics,
    );
  } catch (error) {
    if (
      !(error instanceof CamsClientError && error.status === HTTP_NOT_FOUND)
    ) {
      throw error;
    }

    throw new CommandError(
      {
        code: "extension-not-found",
        details: {
          service: {
            code: error.code,
            message: error.message,
            name: CAMS_NAME,
          },
        },
        exit: "not-found",
        next: [
          {
            command: ["aio", "commerce", "instance", "apps", instance.baseUrl],
            label: "To see the instance's apps and their extension ids, run",
          },
        ],
        message: `${instanceName} has no extension ${extensionId}.`,
        possibleCauses: [
          `Is ${extensionId} the id of the app's extension?`,
          `Is the app associated with ${instanceName}, and not another instance?`,
          "Is the instance in the organization that aio has selected?",
        ],
      },
      { cause: error },
    );
  }
}

/**
 * The possible cause of a missing association when `--workspace` named the workspace: CAMS answers
 * the same for a workspace id it doesn't know.
 *
 * @param workspaceId - What `--workspace` named outside an app project, if anything.
 */
function askWorkspaceId(workspaceId: string | undefined) {
  return workspaceId === undefined
    ? []
    : [`Is ${workspaceId} the workspace's id?`];
}

/**
 * Creates the `not-associated` error of a command that needs an association the workspace lacks.
 * CAMS answers the same for a workspace id it doesn't know, so when `--workspace` named the
 * workspace it asks whether the id is right.
 *
 * @param workspaceId - What `--workspace` named outside an app project, if anything.
 */
export function createNotAssociatedError(workspaceId?: string) {
  return new CommandError({
    code: "not-associated",
    hint: ASSOCIATE_HINT,
    message: NOT_ASSOCIATED_MESSAGE,
    possibleCauses: askWorkspaceId(workspaceId),
  });
}

/**
 * The target of a command that acts on an association: the workspace, the instance and its org.
 *
 * @param association - The association.
 * @param source - Where the instance came from: `--instance`, or the association.
 */
export function describeTarget(
  { instance, orgId, workspaceId, workspaceName }: Association,
  source: "association" | "selector",
) {
  return {
    instance: { baseUrl: instance.baseUrl, type: instance.env },
    org: orgId,
    source,
    workspace: { id: workspaceId, name: workspaceName },
  };
}

/**
 * Base of the commands that act on an app through its association: the app project's, or outside
 * a project the one that `--extension`, `--workspace` or the console selection names.
 */
export abstract class AppCommand<
  T extends typeof Command,
> extends BaseCommand<T> {
  // Keeps oclif's manifest inheriting `baseFlags`, which stops at the first class without statics.
  public static override enableJsonFlag = true;

  // In an app project they act on its workspace, and outside one on the app their flags name.
  protected override readonly project: "required" | "optional" | "none" =
    "optional";

  /**
   * Reads the association the command acts on and prints its instance and where it came from. In
   * an app project it is the project workspace's, and `--workspace` and `--extension` must name it.
   * Outside one it is the association that `--extension` names, else the one of the `--workspace`
   * workspace, else the one of the workspace that `aio console workspace select` selected.
   *
   * In a project, it warns when `.aio` selects another instance, or selects one and the workspace
   * has no association, and when the saved instance can't be resolved without `--instance`. It
   * warns everywhere when the saved default is another instance. It keeps the instance for the hint
   * of a CAMS error about access to it.
   *
   * @param options - `instance`, `workspace` and `extension` are what their flags name,
   * `tokenTimeoutMs` how long reading the access token may take, for a process that can't answer a
   * login, `clearsAio` whether the command clears `.aio` itself when the workspace has no
   * association, so it doesn't warn, and `printContext` whether to print the instance, `false` for a
   * command that prints it itself.
   *
   * @returns The association with its target, and in `instanceName` the name the instance plugin
   * saved for the associated instance, if any, or `null` when the workspace is not associated.
   * @throws A {@link CommandError} If no workspace is selected, the association names no instance,
   * a flag names another workspace, extension or instance than the project's, or `--instance`
   * can't be resolved.
   */
  protected async findAssociation(
    options: AppOptions & {
      clearsAio?: boolean;
      printContext?: boolean;
      tokenTimeoutMs?: number;
    } = {},
  ) {
    const resolved =
      options.instance === undefined
        ? await this.resolveInstanceOrWarn()
        : await this.resolveInstance(options.instance);
    const getToken = async () =>
      await this.readToken({ timeoutMs: options.tokenTimeoutMs });
    const association = this.inProject
      ? await this.readProjectAssociation(options, getToken)
      : await this.readNamedAssociation(options, resolved, getToken);

    if (!association) {
      if (
        this.inProject &&
        resolved?.source === "local" &&
        !options.clearsAio
      ) {
        this.output.log.warn(
          `This workspace is not associated with a Commerce instance, but .aio records ${this.nameInstance(resolved)}.`,
        );
        this.output.next({
          command: ["aio", "commerce", "app", "sync"],
          label: "Clear it from .aio",
        });
      }

      return null;
    }

    const { instance } = association;

    if (resolved?.source === "selector") {
      assertSameInstance(
        instance,
        resolved,
        association.appArgs,
        isSameInstance(instance, resolved.baseUrl)
          ? null
          : await this.lookUpInstance(instance.baseUrl),
      );
    }

    this.warnAboutSavedInstance(instance, resolved, options);

    const source = resolved?.source === "selector" ? "selector" : "association";
    const name =
      resolved && isSameInstance(instance, resolved.baseUrl)
        ? resolved.name
        : undefined;

    if (options.printContext ?? true) {
      this.printContext({
        baseUrl: instance.baseUrl,
        name,
        ...this.describeSource(source, resolved, options),
        workspace: this.describeWorkspace(association, options),
      });
    }

    this.instance = instance;
    return {
      ...association,
      instanceName: name,
      target: describeTarget(association, source),
    };
  }

  /**
   * Reads the association the command acts on, as {@link findAssociation} does, for a command that
   * needs one.
   *
   * @param options - What `--instance`, `--workspace` and `--extension` name.
   *
   * @throws A {@link CommandError} If the workspace is not associated, or as
   * {@link findAssociation} does.
   */
  protected async requireAssociation(options: AppOptions) {
    const association = await this.findAssociation(options);

    if (!association) {
      throw createNotAssociatedError(this.namedWorkspace(options));
    }

    return association;
  }

  /**
   * Fails without a terminal when the app comes from the console selection, which is a saved
   * selection a start never acts on without one. It names `--workspace` and `--extension`.
   *
   * @param options - What `--workspace` and `--extension` name.
   *
   * @throws A {@link CommandError} `missing-input` If no terminal can confirm the app.
   */
  protected requireNamedApp(options: AppOptions) {
    if (this.isFromConsole(options)) {
      this.input.require(
        { workspace: undefined },
        [],
        [
          {
            command: [...this.input.command, "--extension", "<extension>"],
            label: "Or name the app's extension",
          },
        ],
      );
    }
  }

  /**
   * Reads the association of the project's workspace, after checking that `--workspace` and
   * `--extension` name it.
   *
   * @throws A {@link CommandError} If no workspace is selected, or a flag names another workspace or
   * extension.
   */
  private async readProjectAssociation(
    { extension, workspace: workspaceId }: AppOptions,
    getToken: () => Promise<string>,
  ) {
    const workspace = readWorkspace();

    if (workspaceId !== undefined && workspaceId !== workspace.workspaceId) {
      throw new CommandError({
        code: "workspace-mismatch",
        exit: "usage",
        hint: "Leave out --workspace in the app project, or run the command outside it.",
        message: `The app project's workspace is ${workspace.workspaceId}, not ${workspaceId}.`,
      });
    }

    const association = await this.readWorkspaceAssociation(
      workspace,
      getToken,
    );

    if (extension !== undefined && association?.extensionId !== extension) {
      throw new CommandError({
        code: "extension-mismatch",
        exit: "usage",
        hint: "Leave out --extension in the app project, or run the command outside it.",
        message: association
          ? `The app project's extension is ${association.extensionId}, not ${extension}.`
          : `The app project's workspace has no extension, so it isn't ${extension}.`,
      });
    }

    return association;
  }

  /**
   * The workspace whose association the command reads: the project's, else outside a project the
   * one `--workspace` names, else the console selection's.
   *
   * @param options - What `--workspace` and `--extension` name.
   *
   * @returns The workspace, or `null` when `--extension` names the app instead.
   * @throws A {@link CommandError} If no workspace is selected.
   */
  protected async findWorkspace({ extension, workspace }: AppOptions) {
    if (this.inProject) {
      return readWorkspace();
    }

    return extension === undefined
      ? await this.readNamedWorkspace(workspace)
      : null;
  }

  /**
   * Gives an association outside an app project the flag that names its workspace, for its next
   * steps.
   *
   * @param association - The association.
   */
  protected nameApp(association: Association) {
    return this.inProject
      ? association
      : { ...association, appArgs: ["--workspace", association.workspaceId] };
  }

  /**
   * The context row of the workspace outside an app project, and where it came from unless
   * `--workspace` named it.
   *
   * @returns The row's value, or `undefined` in a project or when `--workspace` named it.
   */
  protected describeWorkspace(
    { workspaceId, workspaceName }: Association,
    options: AppOptions,
  ) {
    const origin = this.isFromConsole(options)
      ? " from the console selection"
      : "";
    return this.inProject || options.workspace !== undefined
      ? undefined
      : `${formatWorkspace(workspaceId, workspaceName)}${origin}`;
  }

  /**
   * Reads the workspace's association, with a spinner, after reading the token.
   *
   * @param workspace - The workspace.
   * @param getToken - Reads the user's access token.
   */
  private async readWorkspaceAssociation(
    workspace: Pick<Workspace, "orgId" | "workspaceId">,
    getToken: () => Promise<string>,
  ) {
    // A login may print, so it runs before the spinner starts.
    await getToken();

    return await this.output.spinner(
      "Reading the workspace's association",
      async () => await readAssociation(workspace, getToken, this.diagnostics),
    );
  }

  /**
   * Reads the association outside an app project: by `--extension` on the resolved instance, else
   * by `--workspace`, else by the console selection.
   *
   * @throws A {@link CommandError} If `--extension` has no instance to look in, or no workspace is
   * selected.
   */
  private async readNamedAssociation(
    { extension, workspace }: AppOptions,
    resolved: ResolvedInstance | null,
    getToken: () => Promise<string>,
  ) {
    let association: Association | null;

    if (extension === undefined) {
      association = await this.readWorkspaceAssociation(
        await this.readNamedWorkspace(workspace),
        getToken,
      );
    } else if (resolved) {
      const orgId = await this.readSelectedOrg();

      await getToken();
      association = await this.output.spinner(
        `Reading the extension ${extension}`,
        async () =>
          await readExtension({
            diagnostics: this.diagnostics,
            extensionId: extension,
            getToken,
            instance: { baseUrl: resolved.baseUrl, env: resolved.type },
            instanceName: this.nameInstance(resolved),
            orgId,
          }),
      );
    } else {
      throw new CommandError({
        code: "missing-input",
        exit: "usage",
        hint: "Pass --instance with --extension, or select a default with `aio commerce instance use <instance>`.",
        message: "No Commerce instance to look for the extension in.",
      });
    }

    return association && this.nameApp(association);
  }

  /**
   * The workspace outside an app project: the one `--workspace` names, else the console
   * selection's.
   *
   * @param workspace - What `--workspace` names.
   *
   * @throws A {@link CommandError} If no workspace is selected.
   */
  private async readNamedWorkspace(workspace: string | undefined) {
    return workspace === undefined
      ? readConsoleWorkspace()
      : {
          orgId: await this.readSelectedOrg(),
          workspaceId: workspace,
          workspaceName: undefined,
        };
  }

  /**
   * The workspace id `--workspace` names outside an app project, for the errors that question it.
   *
   * @param options - What `--workspace` names.
   */
  protected namedWorkspace({ workspace }: AppOptions) {
    return this.inProject ? undefined : workspace;
  }

  /**
   * Says that the workspace is not associated, for a command that has nothing to do then, and
   * asks whether the id is right when `--workspace` named the workspace.
   *
   * @param options - What `--workspace` names.
   */
  protected logNotAssociated(options: AppOptions) {
    this.output.log.info(NOT_ASSOCIATED_MESSAGE, {
      possibleCauses: askWorkspaceId(this.namedWorkspace(options)),
    });
  }

  /**
   * Where the context rows say the instance came from. Outside a project, `--extension` looks in
   * the instance the hook resolved, so it comes from there, and `--workspace` names the workspace
   * whose association it comes from.
   *
   * @param source - Where the target says it came from: `--instance`, or the association.
   * @param resolved - The instance the hook resolved, or `null` when none is saved.
   * @param options - What `--workspace` and `--extension` name.
   */
  private describeSource(
    source: "association" | "selector",
    resolved: ResolvedInstance | null,
    { extension, workspace }: AppOptions,
  ) {
    if (this.inProject || source === "selector") {
      return { source };
    }

    if (extension !== undefined && resolved) {
      return { source: resolved.source };
    }

    return { source, sourceWorkspace: workspace };
  }

  /** Whether the app comes from the console selection: outside a project, with no flag naming it. */
  private isFromConsole({ extension, workspace }: AppOptions) {
    return (
      !this.inProject && extension === undefined && workspace === undefined
    );
  }

  /**
   * Warns once when what aio saved names another instance than the associated one: in a project,
   * the instance `.aio` records, or the saved default when `.aio` records none; outside a project,
   * the saved default. It doesn't warn when `--instance` or `--extension` named the instance, since
   * the user chose it.
   *
   * @param instance - The associated instance.
   * @param resolved - The instance the hook resolved, or `null` when none is saved.
   * @param options - What `--instance` and `--extension` name.
   */
  private warnAboutSavedInstance(
    instance: CommerceInstance,
    resolved: ResolvedInstance | null,
    { extension, instance: selector }: AppOptions,
  ) {
    if (selector !== undefined || extension !== undefined) {
      return;
    }

    const associated = this.nameInstance(instance);
    const differs = resolved && !isSameInstance(instance, resolved.baseUrl);
    const recordAssociated = {
      command: ["aio", "commerce", "app", "sync"],
      label: "Record the associated instance in .aio",
    };

    if (this.inProject && differs && resolved.source === "local") {
      this.output.log.warn(
        `This workspace is associated with ${associated}, but .aio records ${this.nameInstance(resolved)}.`,
      );
      this.output.next(recordAssociated);
    } else if (this.inProject && differs && resolved.source === "global") {
      this.output.log.warn(
        `This workspace is associated with ${associated}, but .aio records no instance and the saved default instance is ${this.nameInstance(resolved)}.`,
      );
      this.output.next(recordAssociated);
    } else if (!this.inProject && differs && resolved.source === "global") {
      this.output.log.warn(
        `This workspace is associated with ${associated}, but the saved default instance is ${this.nameInstance(resolved)}.`,
      );
    }
  }
}
