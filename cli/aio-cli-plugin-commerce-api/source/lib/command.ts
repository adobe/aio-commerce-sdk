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
  CommerceCommand,
  getCliEnv,
} from "@adobe/aio-cli-lib-commerce";
import { instanceContext } from "@adobe/aio-cli-lib-commerce/output";
import { getForwardedImsAuthProvider } from "@adobe/aio-commerce-lib-auth";
import * as v from "valibot";

import { ResolvedInstanceSchema, SOURCES } from "#lib/instance";

import type { Command } from "@oclif/core";

/** The plugin that brings the instance plugin, whose hook resolves the instance. */
const COMMERCE_PLUGIN = "@adobe/aio-cli-plugin-commerce";

/** The API key of aio's own login, which Commerce checks against the token. */
const AIO_API_KEYS = {
  prod: "aio-cli-console-auth",
  stage: "aio-cli-console-auth-stage",
} as const;

/**
 * Base class of every command in the plugin: the base command of every `aio commerce` plugin,
 * with the instance the command sends its request to and the credentials it sends.
 */
export abstract class BaseCommand<
  T extends typeof Command,
> extends CommerceCommand<T> {
  // oclif's manifest reads the static flags only down to the first class without own statics.
  public static override baseFlags = CommerceCommand.baseFlags;

  /**
   * Resolves the instance with the instance plugin's `commerce:instance:resolve` hook: the one
   * `selector` names, else the one the `.aio` of the current folder selects, else the saved
   * default, which must belong to the organization selected in aio. Unless `selector` named it,
   * it prints the instance as context rows.
   *
   * @param selector - What `--instance` names: a base URL, a tenant id or an alias.
   *
   * @throws A {@link CommandError} `missing-input` If no instance is selected, or the error the
   * hook threw.
   */
  protected async resolveInstance(selector: string | undefined) {
    const instance = await this.runResolveHook({
      checkOrg: true,
      root: process.cwd(),
      selector,
    });

    if (instance === null) {
      throw new CommandError({
        code: "missing-input",
        exit: "usage",
        hint: "Pass --instance, or select a default with `aio commerce instance use <instance>`.",
        message: "No Commerce instance to send the request to.",
      });
    }

    if (instance.source !== "selector") {
      this.output.context(
        instanceContext({
          baseUrl: instance.baseUrl,
          name: instance.name,
          source: SOURCES[instance.source],
        }),
      );
    }

    return instance;
  }

  /**
   * Reads the token of aio's login, starting aio's browser login on a terminal when there is none,
   * and wraps it as the IMS credentials the SDK's clients take.
   *
   * @throws A {@link CommandError} `not-logged-in` If no token can be read.
   */
  protected async readCredentials() {
    const token = await this.readToken();
    const headers = {
      Authorization: `Bearer ${token}`,
      "x-api-key": AIO_API_KEYS[getCliEnv()],
    };

    return getForwardedImsAuthProvider({
      from: "getter",
      getHeaders: () => headers,
    });
  }

  /**
   * Runs the instance plugin's `commerce:instance:resolve` hook and parses its answer.
   *
   * TODO: Replace with core's `this.runHook` once a core alpha has it (.local/open-items.md).
   *
   * @param options - What the hook takes.
   *
   * @throws A {@link CommandError} `plugin-missing` If no plugin answers the hook, or the error
   * the hook threw.
   */
  private async runResolveHook(options: {
    checkOrg: boolean;
    root: string;
    selector: string | undefined;
  }) {
    const event = "commerce:instance:resolve";

    this.diagnostics.debug(`Running the ${event} hook`, options);
    const { failures, successes } = await this.config.runHook(event, options);
    const [failure] = failures;

    if (failure !== undefined) {
      throw failure.error;
    }

    const [success] = successes;

    if (success === undefined) {
      throw new CommandError({
        code: "plugin-missing",
        message: `No installed plugin answers the ${event} hook, which ${COMMERCE_PLUGIN} provides.`,
        next: [
          {
            command: ["aio", "plugins", "install", COMMERCE_PLUGIN],
            label: `Install ${COMMERCE_PLUGIN}`,
          },
        ],
      });
    }

    // oclif types a hook's answer as any.
    const result: unknown = success.result;

    this.diagnostics.debug(`The ${event} hook answered`, { result });
    return v.parse(ResolvedInstanceSchema, result);
  }
}
