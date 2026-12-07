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

import { BaseCommand } from "#lib/command";
import {
  ENCRYPTION_KEY_ENV_VAR,
  requireValidEncryptionKey,
} from "#lib/encryption";

export default class EncryptionDoctor extends BaseCommand<
  typeof EncryptionDoctor
> {
  public static override summary =
    "Check the key for the password fields of the app's business configuration";

  public static override description =
    `Reads ${ENCRYPTION_KEY_ENV_VAR} from the environment, else from the .env file at the app project's root, and checks it with the app project's @adobe/aio-commerce-lib-config. Exits with 1 when the key is missing or invalid.`;

  public static override examples = ["<%= config.bin %> <%= command.id %>"];

  public async run() {
    this.diagnostics.debug(
      `Using the env file ${join(this.projectRoot, ".env")}`,
    );

    await requireValidEncryptionKey(this.projectRoot);

    this.output.print(`${ENCRYPTION_KEY_ENV_VAR} is valid.`);
  }
}
