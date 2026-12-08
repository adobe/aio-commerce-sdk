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

import { commerceFlags } from "@adobe/aio-cli-lib-commerce";

import { GROUPS, labelChecks } from "#lib/checks/common";
import { checkEncryptionKey } from "#lib/checks/local";
import { BaseCommand } from "#lib/command";
import { ENCRYPTION_KEY_ENV_VAR } from "#lib/encryption";
import { readAppConfig } from "#lib/project";

export default class EncryptionDoctor extends BaseCommand<
  typeof EncryptionDoctor
> {
  public static override summary =
    "Check the key for the password fields of the app's business configuration";

  public static override description =
    `Reads ${ENCRYPTION_KEY_ENV_VAR} from the environment, else from the .env file at the app project's root, and checks it with the app project's @adobe/aio-commerce-lib-config. The key is needed only when a field of the app's business configuration is a password. Exits with 1 when it is needed and missing, or when it is invalid.`;

  public static override examples = [
    "<%= config.bin %> <%= command.id %>",
    "<%= config.bin %> <%= command.id %> --json",
  ];

  public static override enableJsonFlag = true;
  public static override flags = commerceFlags.json;

  public async run() {
    this.diagnostics.debug(
      `Using the env file ${join(this.projectRoot, ".env")}`,
    );

    const config = await readAppConfig(this.projectRoot);
    const needed =
      config.businessConfig?.schema?.some(({ type }) => type === "password") ??
      false;
    const check = await checkEncryptionKey(this.projectRoot, needed);
    const checks = labelChecks(GROUPS.local, [check]);
    this.output.checks(checks);

    return check.status === "failed" ? this.failWith({ checks }) : { checks };
  }
}
