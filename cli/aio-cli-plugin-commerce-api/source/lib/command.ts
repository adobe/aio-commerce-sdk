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
import { getForwardedImsAuthProvider } from "@adobe/aio-commerce-lib-auth";

import type { Command } from "@oclif/core";
import type { ResolvedInstance } from "#lib/instance";

/**
 * The error for a PaaS instance the user typed but never saved, which may be a typo or a URL
 * someone else gave them, so the command doesn't send aio's login to it.
 */
const notSaved = (baseUrl: string) =>
  new CommandError({
    code: "instance-not-saved",
    details: { baseUrl },
    exit: "usage",
    message: `${baseUrl} isn't a saved Commerce instance, so the command won't send your aio login to it.`,
    next: [
      {
        command: ["aio", "commerce", "instance", "alias", baseUrl, "<NAME>"],
        label: "Save it with an alias, then pass the alias",
      },
    ],
  });

/**
 * Base class of every command in the plugin: the base command of every `aio commerce` plugin,
 * with the credentials the request carries.
 */
export abstract class BaseCommand<
  T extends typeof Command,
> extends CommerceCommand<T> {
  // oclif's manifest reads the static flags only down to the first class without own statics.
  public static override baseFlags = CommerceCommand.baseFlags;

  /**
   * The credentials the request carries, as the IMS credentials the SDK's clients take: the
   * Authorization header of `--header`, else the token of aio's login, which is read only then and
   * starts aio's browser login on a terminal when there is none.
   *
   * @param instance - The instance the request goes to.
   * @param headers - The headers of `--header`.
   *
   * @throws A {@link CommandError} `instance-not-saved` If aio's login would go to a PaaS instance
   * that isn't saved on this computer.
   * @throws A {@link CommandError} `not-logged-in` If no token can be read.
   */
  protected async readCredentials(
    instance: ResolvedInstance,
    headers: Headers,
  ) {
    const authorization = headers.get("authorization");

    if (authorization !== null) {
      const apiKey = headers.get("x-api-key");
      const own = {
        Authorization: authorization,
        ...(apiKey !== null && { "x-api-key": apiKey }),
      };

      return getForwardedImsAuthProvider({
        from: "getter",
        getHeaders: () => own,
      });
    }

    // A SaaS host is always Adobe's, so only a PaaS URL can send the token anywhere else.
    if (instance.type === "paas" && !instance.saved) {
      throw notSaved(instance.baseUrl);
    }

    const login = await this.readLoginHeaders();

    return getForwardedImsAuthProvider({
      from: "getter",
      getHeaders: () => login,
    });
  }
}
