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
  /** A Runtime action or sequence declared in a manifest package. */
  type RuntimeAction = {
    annotations?: { "web-export"?: boolean | string };
    web?: boolean | string;
  };

  /** A Runtime package declared under `runtimeManifest.packages`. */
  type RuntimePackage = {
    actions?: Record<string, RuntimeAction | undefined>;
    sequences?: Record<string, RuntimeAction | undefined>;
  };

  /** The loaded configuration of one extension point or standalone app. */
  export type LoadedAppConfig = {
    app: {
      defaultHostname: string;
      hostname: string;
    };
    manifest: {
      full?: {
        packages?: Record<string, RuntimePackage | undefined>;
      };
      packagePlaceholder?: string;
    };
    ow: {
      apihost: string;
      apiversion: string;
      namespace?: string;
      package: string;
    };
  };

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
    all: Record<string, LoadedAppConfig>;
  }>;
}
