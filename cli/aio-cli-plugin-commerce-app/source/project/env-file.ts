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

import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseEnv } from "node:util";

import { hasText } from "#base/text";

const UNQUOTED_VALUE = /^[^\s#"'`]*$/u;
const REGEXP_SPECIAL_CHARACTERS = /[.*+?^${}()|[\]\\]/gu;

/** The path of the `.env` file at the project root. */
export function envFilePath(root: string) {
  return join(root, ".env");
}

async function readEnvFile(envPath: string) {
  try {
    return await readFile(envPath, "utf-8");
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      return;
    }

    throw error;
  }
}

/** The variables of the `.env` file at `envPath`, or `undefined` when there is no file. */
export async function readEnvVariables(envPath: string) {
  const contents = await readEnvFile(envPath);

  return contents === undefined ? undefined : parseEnv(contents);
}

/**
 * Reads a variable from the environment, else from the `.env` file at `envPath`.
 * Returns `undefined` when neither sets it.
 */
export async function readEnvValue(envPath: string, name: string) {
  if (hasText(process.env[name])) {
    return process.env[name];
  }

  const variables = await readEnvVariables(envPath);

  const value = variables?.[name];

  return hasText(value) ? value : undefined;
}

/** Writes `name=value` to the `.env` file at `envPath`, in place of an existing line or at the end. Creates the file if needed. */
export async function writeEnvValue(
  envPath: string,
  name: string,
  value: string,
) {
  const contents = (await readEnvFile(envPath)) ?? "";

  const escapedName = name.replaceAll(REGEXP_SPECIAL_CHARACTERS, "\\$&");
  const existingLine = new RegExp(`^${escapedName}=.*$`, "mu");
  const line = `${name}=${UNQUOTED_VALUE.test(value) ? value : JSON.stringify(value)}`;

  if (existingLine.test(contents)) {
    await writeFile(
      envPath,
      contents.replace(existingLine, () => line),
    );

    return;
  }

  const separator = contents === "" || contents.endsWith("\n") ? "" : "\n";

  await writeFile(envPath, `${contents}${separator}${line}\n`);
}
