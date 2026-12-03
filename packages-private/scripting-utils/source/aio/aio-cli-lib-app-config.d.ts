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

declare module "@adobe/aio-cli-lib-app-config" {
  /**
   * Reads an app config file with its `$include` files merged in.
   *
   * @param appConfigFile - The path of the app config file.
   * @param options - Whether the paths in the config are made absolute.
   *
   * @returns The merged config, and the file and key each config key comes from.
   */
  export function coalesce(
    appConfigFile: string,
    options?: { absolutePaths?: boolean },
  ): Promise<{
    config: Record<string, unknown>;
    includeIndex: Record<string, { file: string; key: string }>;
  }>;

  /**
   * Loads the app config of the app in the working directory, as `aio app info` does.
   *
   * @param options - Whether an app without extensions or application is allowed, and whether the
   * config is validated.
   */
  export function load(options?: {
    allowNoImpl?: boolean;
    validateAppConfig?: boolean;
  }): Promise<unknown>;
}
