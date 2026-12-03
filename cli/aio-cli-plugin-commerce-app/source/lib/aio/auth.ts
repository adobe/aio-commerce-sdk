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

import { stringifyError } from "@adobe/aio-commerce-lib-core/error";
import aioIms from "@adobe/aio-lib-ims";
import { TimeoutError, withTimeout } from "es-toolkit";

import { CommandError } from "#lib/errors";

/** The name of aio's CLI IMS context. */
const CLI_CONTEXT = "cli";

/**
 * The code of the error `@adobe/aio-lib-ims-oauth` throws when a login would open a browser in CI.
 */
const CI_LOGIN_ERROR = "IMSOAUTHCLI_LOGIN_CI_ERROR";

/** The hint of an error that a new aio login fixes. */
export const LOGIN_HINT = "Run `aio login`, then try again.";

/**
 * Picks the IMS context as `aio app deploy` does: the current context, else `cli` with
 * `cli.bare-output` set.
 */
async function resolveContextName() {
  const { context } = aioIms;
  const current = await context.getCurrent();

  if (current && current !== CLI_CONTEXT) {
    return current;
  }

  // Outside I/O Runtime the context is aio's CLI context, the one with `setCli`.
  if ("setCli" in context) {
    await context.setCli({ "cli.bare-output": true }, false);
  }

  return CLI_CONTEXT;
}

/**
 * Creates the function that reads the user's access token from aio's login. On a terminal, a
 * missing login opens aio's browser login.
 *
 * @param timeoutMs - How long a token read may take, for a process that can't answer a login.
 *
 * @returns A function that reads the token, and throws a {@link CommandError} if aio has no valid
 * login.
 */
export function createTokenReader(timeoutMs?: number) {
  // Resolving the context writes aio's config, so a reader does it once.
  let contextName: Promise<string> | undefined;
  return async () => {
    contextName ??= resolveContextName();

    try {
      const name = await contextName;
      return timeoutMs === undefined
        ? await aioIms.getToken(name, {})
        : await withTimeout(() => aioIms.getToken(name, {}), timeoutMs);
    } catch (error) {
      if (
        error instanceof Error &&
        "code" in error &&
        error.code === CI_LOGIN_ERROR
      ) {
        throw new CommandError(
          {
            code: "not-logged-in",
            hint: "Put a server-to-server token in aio's cli context before this step, for example with the oauth_sts step of adobe/aio-apps-action.",
            message:
              "aio is not logged in, and it can't open a browser to log in in CI.",
          },
          { cause: error },
        );
      }

      const reason =
        timeoutMs !== undefined && error instanceof TimeoutError
          ? `No token after ${timeoutMs / 1000} seconds.`
          : stringifyError(error);

      throw new CommandError(
        {
          code: "not-logged-in",
          hint: LOGIN_HINT,
          message: `aio could not get an access token. ${reason}`,
        },
        { cause: error },
      );
    }
  };
}
