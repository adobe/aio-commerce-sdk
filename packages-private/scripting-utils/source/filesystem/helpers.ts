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

import * as v from "valibot";

/** The error Node throws when a file doesn't exist. */
const FileNotFoundSchema = v.object({ code: v.literal("ENOENT") });

/**
 * Reads a text file that may not exist.
 *
 * @param filePath - The path of the file to read.
 *
 * @returns The content, or `undefined` when there is no file.
 */
export async function readOptionalFile(filePath: string) {
  try {
    return await readFile(filePath, "utf-8");
  } catch (error) {
    if (v.is(FileNotFoundSchema, error)) {
      return;
    }

    throw error;
  }
}

/**
 * Touch a file, creating it if it doesn't exist.
 * @param filePath The path of the file to touch
 */
export async function touch(filePath: string) {
  await writeFile(filePath, "", { flag: "wx" }).catch((e) => {
    if (e.code !== "EEXIST") {
      throw e;
    }
  });
}
