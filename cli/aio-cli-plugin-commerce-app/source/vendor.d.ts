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

declare module "@adobe/aio-lib-core-config" {
  /** aio's config: the global and local config files, the environment variables and the project's `.env`. */
  const config: {
    /**
     * Reads the value at a dotted key.
     *
     * @param key - The dotted key, such as `project.workspace.name`.
     * @param source - Where to read it from. Defaults to all sources merged.
     */
    get: (key: string, source?: "env" | "global" | "local") => unknown;

    /** Reads the config files and the environment variables again. */
    reload: () => void;
  };

  export default config;
}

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
   * Reads the app project in the working directory: its app config, with each extension's config
   * merged with the project's aio config, such as the Runtime namespace.
   *
   * @param options - Whether the app config is checked against its JSON schema.
   *
   * @returns The config of each extension and of the standalone app, by name.
   */
  export function load(options?: { validateAppConfig?: boolean }): Promise<{
    all: Record<string, { ow: { namespace?: string } }>;
  }>;
}

declare module "@adobe/aio-lib-runtime" {
  /** The helpers of aio's Runtime library. */
  export const utils: {
    /**
     * Builds the URL of each action of a config that `load` returns, as `aio app get-url` does.
     *
     * @param appConfig - The config of one extension or of the standalone app.
     * @param isRemoteDev - Whether the URLs point at Runtime's API host instead of the CDN.
     *
     * @returns The URLs by `<package>/<action>`.
     */
    getActionUrls: (
      appConfig: unknown,
      isRemoteDev?: boolean,
    ) => Record<string, string>;
  };
}
