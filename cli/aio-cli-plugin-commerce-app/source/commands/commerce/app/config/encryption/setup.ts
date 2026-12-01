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

import { generateEncryptionKey } from "@adobe/aio-commerce-lib-config";
import { log } from "@clack/prompts";
import { Flags } from "@oclif/core";

import { BaseCommand } from "#base-command";
import {
  ENCRYPTION_KEY_ENV_VAR,
  readEncryptionKey,
  writeEncryptionKey,
} from "#encryption-key";

export default class EncryptionSetup extends BaseCommand<
  typeof EncryptionSetup
> {
  public static override summary =
    "Add an encryption key for password config fields to the project's .env file.";

  public static override description =
    `Writes a new ${ENCRYPTION_KEY_ENV_VAR} to the .env file at the project root. When the key is already set, in that file or in the environment, the command changes nothing.`;

  public static override flags = {
    "dry-run": Flags.boolean({
      description: "Show what the command would write, without writing it.",
    }),
  };

  public async run() {
    const envPath = join(this.projectRoot, ".env");
    this.logger.debug(`Using the env file ${envPath}`);

    if (await readEncryptionKey(envPath)) {
      log.info(`${ENCRYPTION_KEY_ENV_VAR} is already set.`);
      return;
    }

    if (this.flags["dry-run"]) {
      log.info(`Would add a new ${ENCRYPTION_KEY_ENV_VAR} to ${envPath}.`);
      return;
    }

    await writeEncryptionKey(envPath, generateEncryptionKey());
    log.success(`Added a new ${ENCRYPTION_KEY_ENV_VAR} to ${envPath}.`);
  }
}
