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

import { CommandError, errorCode } from "#base/error";

const CLI_CONTEXT = "cli";

/** The hint of an error that a new aio login fixes. */
export const LOGIN_HINT = "Run `aio login`, then try again.";

/** The context of aio's own config, which `@adobe/aio-lib-ims` uses outside I/O Runtime. */
type CliContext = {
  setCli: (
    contextData: { "cli.bare-output": boolean },
    local?: boolean,
  ) => Promise<void>;
};

/** The code of the error `@adobe/aio-lib-ims-oauth` throws when a login would open a browser in CI. */
const CI_LOGIN_ERROR = "IMSOAUTHCLI_LOGIN_CI_ERROR";

/**
 * Picks the IMS context as `aio app deploy` does: the current context, else `cli`, which needs
 * `cli.bare-output` for its login to work.
 */
async function resolveContextName() {
  const current = await aioIms.context.getCurrent();

  if (current && current !== CLI_CONTEXT) {
    return current;
  }

  // SAFETY: outside I/O Runtime, @adobe/aio-lib-ims's context is its CLI context, which has setCli.
  await (aioIms.context as CliContext).setCli(
    { "cli.bare-output": true },
    false,
  );

  return CLI_CONTEXT;
}

function toLoginError(error: unknown) {
  if (errorCode(error) === CI_LOGIN_ERROR) {
    return new CommandError(
      {
        code: "not-logged-in",
        hint: "Put a server-to-server token in aio's cli context before this step, for example with the oauth_sts step of adobe/aio-apps-action.",
        message:
          "aio is not logged in, and it can't open a browser to log in in CI.",
      },
      { cause: error },
    );
  }

  return new CommandError(
    {
      code: "not-logged-in",
      hint: LOGIN_HINT,
      message: `aio could not get an access token. ${stringifyError(error)}`,
    },
    { cause: error },
  );
}

/** Rejects after `timeoutMs` with a login error, so a caller without a terminal never waits for a login. */
async function withTimeout(token: Promise<string>, timeoutMs: number) {
  let timer: NodeJS.Timeout | undefined;

  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new Error(`No token after ${timeoutMs / 1000} seconds.`));
    }, timeoutMs);
  });

  try {
    return await Promise.race([token, timeout]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Creates the function that reads the user's access token from aio's login. On a terminal, a
 * missing login opens aio's browser login.
 *
 * @param timeoutMs - How long a token read may take, for a process that can't answer a login.
 */
export function createTokenReader(timeoutMs?: number) {
  let contextName: Promise<string> | undefined;

  const readToken = async () => {
    contextName ??= resolveContextName();

    return await aioIms.getToken(await contextName, {});
  };

  return async () => {
    try {
      return timeoutMs === undefined
        ? await readToken()
        : await withTimeout(readToken(), timeoutMs);
    } catch (error) {
      throw toLoginError(error);
    }
  };
}
