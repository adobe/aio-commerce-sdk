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

import { format, getFileInfo, resolveConfig } from "prettier";

/** The path of App Builder's app config, relative to the project root. */
export const APP_CONFIG_PATH = "app.config.yaml";

/**
 * Formats a file the plugin creates with prettier and the project's prettier config, when prettier
 * knows its language.
 *
 * @param path - The file's path, which picks the language and the config.
 * @param content - The file's content.
 */
export async function formatNewFile(path: string, content: string) {
  const { inferredParser } = await getFileInfo(path);

  if (!inferredParser) {
    return content;
  }

  return await format(content, {
    ...(await resolveConfig(path)),
    filepath: path,
  });
}
