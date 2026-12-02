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

import { BaseCommand } from "#base/command";
import { log } from "#output/log";
import { value } from "#output/style";
import {
  ENCRYPTION_KEY_ENV_VAR,
  requireValidEncryptionKey,
} from "#project/encryption-key";
import { envFilePath } from "#project/env-file";
import { loadLibConfig } from "#project/lib-app";

export default class EncryptionDoctor extends BaseCommand<
  typeof EncryptionDoctor
> {
  public static override summary =
    "Check that the project has a valid encryption key for password config fields.";

  public static override description =
    `Reads ${ENCRYPTION_KEY_ENV_VAR} from the environment, else from the .env file at the project root, and checks it with the project's @adobe/aio-commerce-lib-config. Exits with 1 when the key is missing or invalid.`;

  public async run() {
    this.logger.debug(`Using the env file ${envFilePath(this.projectRoot)}`);

    await requireValidEncryptionKey(
      this.projectRoot,
      loadLibConfig(this.projectRoot),
    );

    log.success(`${value(ENCRYPTION_KEY_ENV_VAR)} is valid.`);
  }
}
