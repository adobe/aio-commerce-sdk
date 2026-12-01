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

import { join } from "node:path";

import { validateEncryptionKey } from "@adobe/aio-commerce-lib-config";
import { log } from "@clack/prompts";

import { BaseCommand } from "#base-command";
import { CommandError } from "#command-error";
import { ENCRYPTION_KEY_ENV_VAR, readEncryptionKey } from "#encryption-key";

const SETUP_COMMAND = "aio commerce app config encryption setup";

export default class EncryptionDoctor extends BaseCommand<
  typeof EncryptionDoctor
> {
  public static override summary =
    "Check that the project has a valid encryption key for password config fields.";

  public static override description =
    `Reads ${ENCRYPTION_KEY_ENV_VAR} from the environment, else from the .env file at the project root, and checks that it is 64 hex characters. Exits with 1 when the key is missing or invalid.`;

  public async run() {
    const envPath = join(this.projectRoot, ".env");
    this.logger.debug(`Using the env file ${envPath}`);

    const key = await readEncryptionKey(envPath);
    if (!key) {
      throw new CommandError({
        code: "encryption-key-not-set",
        hint: `Run \`${SETUP_COMMAND}\` to generate one.`,
        message: `${ENCRYPTION_KEY_ENV_VAR} is not set in ${envPath} or in the environment.`,
      });
    }

    try {
      validateEncryptionKey(key);
    } catch (error) {
      throw new CommandError(
        {
          code: "encryption-key-invalid",
          hint: `Fix the value, or remove it and run \`${SETUP_COMMAND}\` to generate a new one.`,
          message: `${ENCRYPTION_KEY_ENV_VAR} is invalid. ${error instanceof Error ? error.message : ""}`,
        },
        { cause: error },
      );
    }

    log.success(`${ENCRYPTION_KEY_ENV_VAR} is valid.`);
  }
}
