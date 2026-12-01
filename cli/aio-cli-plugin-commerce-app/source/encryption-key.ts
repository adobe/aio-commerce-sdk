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

import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { parseEnv } from "node:util";

export const ENCRYPTION_KEY_ENV_VAR = "AIO_COMMERCE_CONFIG_ENCRYPTION_KEY";

const ENCRYPTION_KEY_LINE = new RegExp(`^${ENCRYPTION_KEY_ENV_VAR}=.*$`, "mu");

/** Returns the path of the project's `.env` file: next to the nearest `package.json`, else in the working directory. */
export function findEnvFile() {
  const cwd = process.cwd();

  for (let dir = cwd; ; dir = dirname(dir)) {
    if (existsSync(join(dir, "package.json"))) {
      return join(dir, ".env");
    }

    if (dirname(dir) === dir) {
      return join(cwd, ".env");
    }
  }
}

async function readEnvFile(envPath: string) {
  try {
    return await readFile(envPath, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return "";
    }

    throw error;
  }
}

/**
 * Reads the encryption key from the environment, else from the `.env` file at `envPath`.
 * Returns `undefined` when neither sets it.
 */
export async function readEncryptionKey(envPath: string) {
  if (process.env[ENCRYPTION_KEY_ENV_VAR]) {
    return process.env[ENCRYPTION_KEY_ENV_VAR];
  }

  const key = parseEnv(await readEnvFile(envPath))[ENCRYPTION_KEY_ENV_VAR];
  return key || undefined;
}

/** Writes `key` to the `.env` file at `envPath`, in place of an existing key line or at the end. Creates the file if needed. */
export async function writeEncryptionKey(envPath: string, key: string) {
  const contents = await readEnvFile(envPath);
  const line = `${ENCRYPTION_KEY_ENV_VAR}=${key}`;

  if (ENCRYPTION_KEY_LINE.test(contents)) {
    await writeFile(envPath, contents.replace(ENCRYPTION_KEY_LINE, line));
    return;
  }

  const separator = contents === "" || contents.endsWith("\n") ? "" : "\n";
  await writeFile(envPath, `${contents}${separator}${line}\n`);
}
