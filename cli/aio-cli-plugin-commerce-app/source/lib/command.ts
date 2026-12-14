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

import { CommandError, CommerceCommand } from "@adobe/aio-cli-lib-commerce";
import { instanceContext } from "@adobe/aio-cli-lib-commerce/output";
import { CommerceSdkValidationError } from "@adobe/aio-commerce-lib-core/error";
import { HTTP_NOT_FOUND } from "@adobe/aio-commerce-lib-core/responses";
import { CamsClientError } from "@aio-commerce-sdk/cams-client";
import { Config, Errors } from "@oclif/core";
import { isHTTPError } from "ky";
import * as v from "valibot";

import {
  nameInstance,
  ResolvedInstanceSchema,
  SOURCES,
} from "#lib/aio/instance";
import { CAMS_NAME } from "#lib/cams";
import { ENCRYPTION_KEY_ENV_VAR } from "#lib/encryption";
import { enterProject, isInProject } from "#lib/project";

import type { InstanceRequest } from "@adobe/aio-cli-lib-commerce";
import type { CommerceEnv } from "@adobe/aio-commerce-lib-core/commerce";
import type { CommerceInstance } from "@aio-commerce-sdk/cams-client";
import type { Command, Hook } from "@oclif/core";
import type { ResolvedInstance } from "#lib/aio/instance";

/** The plugin that brings the instance plugin, whose hooks resolve and bind instances. */
const COMMERCE_PLUGIN = "@adobe/aio-cli-plugin-commerce";

/**
 * Whether the credential has access to a Commerce instance of each deployment type, as a question,
 * and what to do when it doesn't.
 */
const COMMERCE_ACCESS = {
  paas: {
    fix: "make it one, with those permissions.",
    question:
      "Is the workspace credential's technical account an admin user in the Commerce instance, with the permissions the app needs?",
  },
  saas: {
    fix: "add them.",
    question:
      "Does the workspace credential have the Adobe Commerce as a Cloud Service API, with a profile for the Commerce instance?",
  },
} as const;

/**
 * What the user can do about a failed call to CAMS: a hint, and the possible causes of a refusal
 * whose cause CAMS doesn't say, as questions.
 *
 * @param error - The failed call's error.
 * @param commerceEnv - The deployment type of the instance the call was about, when known.
 */
function camsGuidance(
  error: CamsClientError,
  commerceEnv: CommerceEnv | undefined,
) {
  switch (error.code) {
    // CAMS's access refusals don't say which access is missing, so each is only a guess.
    case "commerce-access-denied": {
      if (commerceEnv === undefined) {
        return {
          hint: "If not, on PaaS make the account an admin user with those permissions, and on SaaS add the API and the profile.",
          possibleCauses: [
            `On PaaS: ${COMMERCE_ACCESS.paas.question}`,
            `On SaaS: ${COMMERCE_ACCESS.saas.question}`,
          ],
        };
      }

      const { fix, question } = COMMERCE_ACCESS[commerceEnv];
      return { hint: `If not, ${fix}`, possibleCauses: [question] };
    }

    case "invalid-token": {
      return {
        hint: "Log in again with `aio login`, then run the command again.",
      };
    }

    case "project-access-denied": {
      return {
        hint: "If not, add it.",
        possibleCauses: [
          "Does the workspace credential have the I/O Management API?",
        ],
      };
    }

    default: {
      return { hint: error.retryable ? "Try again in a moment." : undefined };
    }
  }
}

/**
 * The issues of the first validation error among an error and its causes, each as the path of the
 * value, what the schema expected and the kind of check, without the value itself.
 *
 * @param error - An error a command threw.
 *
 * @returns The issues, or `undefined` when no validation error caused it.
 */
function findSchemaIssues(error: Error) {
  let cause: unknown = error;

  while (cause instanceof Error) {
    if (cause instanceof CommerceSdkValidationError) {
      return cause.issues.map(({ expected, kind, path, type }) => ({
        expected,
        kind,
        path: path?.map(({ key }) => String(key)).join(".") ?? "",
        type,
      }));
    }

    ({ cause } = cause);
  }
}

/**
 * Turns a failed call to CAMS into the {@link CommandError} a command reports, with CAMS's code,
 * and with CAMS's own code and message in `details.service`.
 *
 * @param error - An error a command threw, or one of its causes.
 * @param commerceEnv - The deployment type of the Commerce instance the command acts on, which
 * picks the hint of a CAMS error about access to it.
 *
 * @returns The command error, or `undefined` when the error is not a failed call to CAMS.
 */
export function toCamsCommandError(error: Error, commerceEnv?: CommerceEnv) {
  // ky's retry hook gets ky's own error, before the client reads CAMS's answer from it.
  if (isHTTPError(error)) {
    const { status, statusText } = error.response;
    return new CommandError(
      {
        code: "cams-request-failed",
        details: { service: { code: String(status), name: CAMS_NAME } },
        message: `The ${CAMS_NAME} answered with HTTP ${[status, statusText].filter(Boolean).join(" ")}`,
      },
      { cause: error },
    );
  }

  if (!(error instanceof CamsClientError)) {
    return;
  }

  return new CommandError(
    {
      code: error.code ?? "cams-request-failed",
      details: {
        service: { code: error.code, message: error.message, name: CAMS_NAME },
      },
      exit: error.status === HTTP_NOT_FOUND ? "not-found" : "failed",
      ...camsGuidance(error, commerceEnv),
      message: error.message,
      retryable: error.retryable,
    },
    { cause: error },
  );
}

/**
 * Turns any error into the {@link CommandError} that the command reports, as the base command
 * does: a command error, else a failed call to CAMS with CAMS's code, else `unexpected-error`.
 *
 * @param error - What the command threw.
 * @param commerceEnv - The deployment type of the Commerce instance the command acts on, which
 * picks the hint of a CAMS error about access to it.
 */
export function toCommandError(error: unknown, commerceEnv?: CommerceEnv) {
  return CommandError.from(error, (cause) =>
    toCamsCommandError(cause, commerceEnv),
  );
}

/**
 * Base class of every command in the plugin: the base command of every `aio commerce` plugin, run
 * from the root of the app project, which reports a failed call to CAMS with CAMS's code.
 */
export abstract class BaseCommand<
  T extends typeof Command,
> extends CommerceCommand<T> {
  // oclif's manifest reads the static flags only down to the first class without own statics.
  public static override baseFlags = CommerceCommand.baseFlags;

  protected override readonly secretKeys = [ENCRYPTION_KEY_ENV_VAR];

  /**
   * Whether the command runs in an app project, whose root becomes the working directory: always,
   * when the working directory is in one, or never.
   */
  protected readonly project: "required" | "optional" | "none" = "required";

  /**
   * Whether the command needs the project's lib-app to start. A command that reports a missing
   * lib-app instead runs at the folder of the project's `package.json` without one.
   */
  protected readonly requiresLibApp: boolean = true;

  /**
   * The folder the command works in, which is also the working directory: the root of the app
   * project, or the working directory it started in when it runs outside one.
   */
  protected projectRoot!: string;

  /** Whether the command runs in an app project. */
  protected inProject!: boolean;

  /**
   * The Commerce instance the command acts on, set where the command reads its association or
   * selects an instance. A CAMS error about access to the instance tells what its deployment type
   * needs.
   */
  protected instance?: CommerceInstance;

  /** The instances the instance plugin resolved for the command, which {@link nameInstance} names. */
  private readonly resolvedInstances: ResolvedInstance[] = [];

  protected override mapError = (error: Error) =>
    toCamsCommandError(error, this.instance?.env);

  /**
   * Reports the error as core does, after writing to diagnostics where an answer didn't match its
   * schema, when that caused it.
   *
   * @param error - What the command threw.
   */
  protected override async catch(error: Error) {
    const issues = findSchemaIssues(error);

    if (issues) {
      this.diagnostics.debug("An answer didn't match its schema", { issues });
    }

    return await super.catch(error);
  }

  /**
   * Parses the flags and arguments and enters the app project, when the command requires one or
   * the working directory is in one.
   *
   * @throws A {@link CommandError} If the flags or arguments are invalid, or a command that
   * requires a project runs outside one.
   */
  public override async init() {
    await super.init();
    this.projectRoot = process.cwd();
    this.inProject = false;

    if (
      this.project === "required" ||
      (this.project === "optional" && (await isInProject(this.projectRoot)))
    ) {
      this.projectRoot = await enterProject({
        withoutLibApp: !this.requiresLibApp,
      });
      this.inProject = true;
    }
  }

  /** Runs this command inside an oclif hook without reloading the CLI config. */
  public async execute() {
    return await this._run();
  }

  /**
   * Resolves an instance with the instance plugin's `commerce:instance:resolve` hook: the one
   * `selector` names, else the one the `.aio` at the project's root names, else the saved default.
   *
   * @param selector - What `--instance` names: a base URL, a tenant id or an alias.
   * @param options - `checkOrg` whether a saved instance must belong to the organization selected
   * in aio.
   *
   * @returns The instance and where it came from, or `null` when none is saved.
   * @throws A {@link CommandError} `plugin-missing` If no plugin answers the hook, or the error the
   * hook threw, such as `org-mismatch` with `checkOrg`.
   */
  protected async resolveInstance(
    selector?: string,
    options: { checkOrg?: boolean } = {},
  ) {
    const resolved = await this.runHook({
      answer: ResolvedInstanceSchema,
      event: "commerce:instance:resolve",
      options: { checkOrg: options.checkOrg, root: this.projectRoot, selector },
      provider: COMMERCE_PLUGIN,
    });

    if (resolved) {
      this.resolvedInstances.push(resolved);
    }

    return resolved;
  }

  /**
   * Resolves the instance the command acts on with core's `requireInstance`, from the project's
   * root, and keeps it for {@link nameInstance}. Unless `selector` named it, core prints it as
   * context.
   *
   * @param selector - What the instance argument or `--instance` names.
   * @param options - `checkOrg` whether a saved instance must belong to the organization selected
   * in aio, and `context` whether core prints the instance, both on by default, and `next`, the
   * command's own steps for `missing-input`.
   *
   * @throws A {@link CommandError} `missing-input` If no instance is given, selected or saved, or
   * the error the hook threw.
   */
  protected async requireSelectedInstance(
    selector: string | undefined,
    options: Omit<InstanceRequest<unknown>, "answer" | "root"> = {},
  ) {
    const resolved = await this.requireInstance(selector, {
      ...options,
      answer: ResolvedInstanceSchema,
      root: this.projectRoot,
    });

    this.resolvedInstances.push(resolved);
    return resolved;
  }

  /**
   * Names an instance in a message, a prompt, a receipt or a spinner: its alias, else its name, with
   * its tenant id for SaaS or its base URL for PaaS, when the instance plugin resolved it for the
   * command, else its base URL alone.
   *
   * @param instance - The instance, such as the one the workspace is associated with.
   */
  protected nameInstance(instance: { baseUrl: string }) {
    return nameInstance(instance, ...this.resolvedInstances);
  }

  /**
   * Reads aio's token without starting a login and resolves the saved instance, for a command that
   * reports what it can't read instead of failing.
   *
   * @returns The two reads, settled.
   */
  protected async readTokenAndInstance() {
    // The reads end before a spinner starts, since nothing else may print while it spins.
    const [saved, token] = await Promise.allSettled([
      this.resolveInstance(),
      this.readToken({ login: false }),
    ]);
    return { saved, token };
  }

  /**
   * Resolves the instance as {@link resolveInstance} does without a selector, for a command that
   * acts on the association whatever the hook answers. When the hook fails, it warns with the
   * error's message and next steps instead.
   *
   * @returns The instance and where it came from, or `null` when none is saved or the hook failed.
   */
  protected async resolveInstanceOrWarn() {
    try {
      return await this.resolveInstance();
    } catch (error) {
      const { message, next } = toCommandError(error);
      this.output.log.warn(message);

      for (const step of next) {
        this.output.next(step);
      }

      return null;
    }
  }

  /**
   * Resolves the instance at `baseUrl` only to name it, such as the associated instance in a
   * refusal. A failed lookup only costs the name, so it goes to diagnostics.
   *
   * @param baseUrl - The instance's base URL.
   *
   * @returns The instance, or `null` when the hook failed.
   */
  protected async lookUpInstance(baseUrl: string) {
    try {
      return await this.resolveInstance(baseUrl);
    } catch (error) {
      this.diagnostics.debug("Couldn't look up the instance to name it", {
        baseUrl,
        error,
      });

      return null;
    }
  }

  /**
   * Prints the instance the command acts on as context rows, with its name when the instance
   * plugin saved one and where it came from, unless `--instance` named it. A workspace row comes
   * first when the command names one.
   *
   * @param target - The instance, its name and where it came from, and the workspace row's value.
   * `sourceWorkspace` is the workspace `--workspace` named, whose association the instance came
   * from.
   */
  protected printContext({
    baseUrl,
    name,
    source,
    sourceWorkspace,
    workspace,
  }: {
    baseUrl: string;
    name?: string;
    source: keyof typeof SOURCES | "selector";
    sourceWorkspace?: string;
    workspace?: string;
  }) {
    let sourceText: string | undefined;

    if (sourceWorkspace !== undefined) {
      sourceText = `associated with workspace ${sourceWorkspace}`;
    } else if (source !== "selector") {
      sourceText = SOURCES[source];
    }

    const rows = [
      ...(workspace === undefined ? [] : [["Workspace", workspace] as const]),
      ...(sourceText === undefined
        ? []
        : instanceContext({ baseUrl, name, source: sourceText })),
    ];

    if (rows.length > 0) {
      this.output.context(rows);
    }
  }

  /**
   * Binds an instance to the `.aio` at the project's root with the instance plugin's
   * `commerce:instance:bind` hook, or clears that binding.
   *
   * @param baseUrl - The instance's base URL, or `null` to clear the binding.
   *
   * @throws A {@link CommandError} `plugin-missing` If no plugin answers the hook, or the error the
   * hook threw, such as `invalid-project-file` for a `.aio` that aio can't parse.
   */
  protected async bindInstance(baseUrl: string | null) {
    await this.runHook({
      answer: v.unknown(),
      event: "commerce:instance:bind",
      options: { baseUrl, root: this.projectRoot },
      provider: COMMERCE_PLUGIN,
    });
  }
}

/**
 * Runs a hook command class inside an oclif hook, restoring the working directory and turning any
 * failure into an oclif exit error so `config.runHook` aborts the command that triggered the hook.
 *
 * @param CommandClass - The hook command class to run.
 * @param hook - The oclif hook context.
 */
export async function runHookCommand(
  CommandClass: new (
    argv: string[],
    config: Config,
  ) => BaseCommand<typeof Command>,
  hook: Hook.Context,
) {
  const startDir = process.cwd();
  const config =
    hook.config instanceof Config
      ? hook.config
      : await Config.load(hook.config);

  try {
    await new CommandClass([], config).execute();
  } catch (error) {
    if (error instanceof Errors.ExitError) {
      const code = error.oclif.exit ?? 1;

      if (code !== 0) {
        hook.exit(code);
      }

      return;
    }

    hook.error(error instanceof Error ? error : String(error), { exit: 1 });
  } finally {
    if (process.cwd() !== startDir) {
      process.chdir(startDir);
    }
  }

  if (typeof process.exitCode === "number" && process.exitCode !== 0) {
    const code = process.exitCode;
    process.exitCode = undefined;
    hook.exit(code);
  }
}
