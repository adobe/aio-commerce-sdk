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

import { CommandError } from "#base/error";
import { hasText } from "#base/text";
import { envFilePath, readEnvValue, writeEnvValue } from "#project/env-file";

import type { LibConfigModule } from "#project/lib-app";

export const ENCRYPTION_KEY_ENV_VAR = "AIO_COMMERCE_CONFIG_ENCRYPTION_KEY";

const SETUP_COMMAND = "aio commerce app config encryption setup";

/** Reads the encryption key from the environment, else from the project's `.env` file. */
export async function readEncryptionKey(root: string) {
  return await readEnvValue(envFilePath(root), ENCRYPTION_KEY_ENV_VAR);
}

/** Writes a new encryption key to the project's `.env` file. */
export async function writeNewEncryptionKey(
  root: string,
  libConfig: LibConfigModule,
) {
  await writeEnvValue(
    envFilePath(root),
    ENCRYPTION_KEY_ENV_VAR,
    libConfig.generateEncryptionKey(),
  );
}

/**
 * Checks the project's encryption key with lib-config.
 * @throws A {@link CommandError} If the key is missing or invalid.
 */
export async function requireValidEncryptionKey(
  root: string,
  libConfig: LibConfigModule,
) {
  const key = await readEncryptionKey(root);

  if (!hasText(key)) {
    throw new CommandError({
      code: "encryption-key-not-set",
      hint: `Run \`${SETUP_COMMAND}\` to generate one.`,
      message: `${ENCRYPTION_KEY_ENV_VAR} is not set in ${envFilePath(root)} or in the environment.`,
    });
  }

  try {
    libConfig.validateEncryptionKey(key);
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
}

/**
 * Creates the project's encryption key when it is missing, else checks it.
 * @returns Whether it created the key.
 * @throws A {@link CommandError} If the existing key is invalid.
 */
export async function ensureEncryptionKey(
  root: string,
  libConfig: LibConfigModule,
) {
  if (hasText(await readEncryptionKey(root))) {
    await requireValidEncryptionKey(root, libConfig);

    return false;
  }

  await writeNewEncryptionKey(root, libConfig);

  return true;
}
