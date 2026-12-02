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

import { stringifyError } from "@adobe/aio-commerce-lib-core/error";
import {
  readEnvFile,
  writeEnvValues,
} from "@aio-commerce-sdk/scripting-utils/env";

import { CommandError } from "#base/error";

import type { LibConfigModule } from "#project/lib-app";

/** The variable that holds the key lib-config encrypts password config fields with. */
export const ENCRYPTION_KEY_ENV_VAR = "AIO_COMMERCE_CONFIG_ENCRYPTION_KEY";

const SETUP_COMMAND = "aio commerce app config encryption setup";

/** Reads the encryption key from the environment, else from the project's `.env` file, or `undefined` when neither sets it. */
export async function readEncryptionKey(root: string) {
  if (process.env[ENCRYPTION_KEY_ENV_VAR]) {
    return process.env[ENCRYPTION_KEY_ENV_VAR];
  }

  const variables = await readEnvFile(join(root, ".env"));
  return variables?.[ENCRYPTION_KEY_ENV_VAR] || undefined;
}

/** Writes a new encryption key to the project's `.env` file. */
export async function writeNewEncryptionKey(
  root: string,
  libConfig: LibConfigModule,
) {
  await writeEnvValues(join(root, ".env"), {
    [ENCRYPTION_KEY_ENV_VAR]: libConfig.generateEncryptionKey(),
  });
}

/**
 * Checks an encryption key with lib-config.
 *
 * @param key - The key.
 * @param libConfig - The project's lib-config.
 * @throws A {@link CommandError} If the key is invalid.
 */
function validateEncryptionKey(key: string, libConfig: LibConfigModule) {
  try {
    libConfig.validateEncryptionKey(key);
  } catch (error) {
    throw new CommandError(
      {
        code: "encryption-key-invalid",
        hint: `Fix the value, or remove it and run \`${SETUP_COMMAND}\` to generate a new one.`,
        message: `${ENCRYPTION_KEY_ENV_VAR} is invalid. ${stringifyError(error)}`,
      },
      { cause: error },
    );
  }
}

/**
 * Checks the project's encryption key with lib-config.
 *
 * @throws A {@link CommandError} If the key is missing or invalid.
 */
export async function requireValidEncryptionKey(
  root: string,
  libConfig: LibConfigModule,
) {
  const key = await readEncryptionKey(root);

  if (!key) {
    throw new CommandError({
      code: "encryption-key-not-set",
      hint: `Run \`${SETUP_COMMAND}\` to generate one.`,
      message: `${ENCRYPTION_KEY_ENV_VAR} is not set in ${join(root, ".env")} or in the environment.`,
    });
  }

  validateEncryptionKey(key, libConfig);
}

/**
 * Creates the project's encryption key when it is missing, else checks it.
 *
 * @returns Whether it created the key.
 * @throws A {@link CommandError} If the existing key is invalid.
 */
export async function ensureEncryptionKey(
  root: string,
  libConfig: LibConfigModule,
) {
  const key = await readEncryptionKey(root);

  if (key) {
    validateEncryptionKey(key, libConfig);
    return false;
  }

  await writeNewEncryptionKey(root, libConfig);
  return true;
}
