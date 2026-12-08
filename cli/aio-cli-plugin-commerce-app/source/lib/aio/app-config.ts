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

import { coalesce } from "@adobe/aio-cli-lib-app-config";
import { CommandError } from "@adobe/aio-cli-lib-commerce";
import { stringifyError } from "@adobe/aio-commerce-lib-core/error";
import { parseOrThrow } from "@aio-commerce-sdk/runtime-utils/valibot";
import * as v from "valibot";

import { APP_CONFIG_PATH } from "#lib/files";

/** The runtime package of the actions lib-app generates. */
export const GENERATED_PACKAGE = "app-management";

/** Values of the `web` action property that expose the action over HTTP. */
const WEB_ACTION_VALUES = new Set<unknown>([true, "yes", "raw"]);

/** The part of an application or extension point's config that declares its runtime actions. */
const ImplementationSchema = v.optional(
  v.looseObject({
    runtimeManifest: v.optional(
      v.looseObject({
        packages: v.optional(
          v.record(
            v.string(),
            v.looseObject({
              actions: v.optional(
                v.record(
                  v.string(),
                  v.looseObject({
                    function: v.optional(v.string()),
                    web: v.optional(v.unknown()),
                  }),
                ),
              ),
            }),
          ),
        ),
      }),
    ),
  }),
);

/** The parts of `app.config.yaml`, with its includes merged, that declare runtime actions. */
const AppConfigSchema = v.looseObject({
  application: ImplementationSchema,
  extensions: v.optional(v.record(v.string(), ImplementationSchema)),
});

/** A runtime action that `app.config.yaml` declares, with its includes. */
export type AppAction = {
  /** `application` for a standalone app, else the extension point's id. */
  extension: string;
  package: string;
  name: string;
  /** The absolute path of the action's code, or `undefined` when it declares none. */
  function: string | undefined;
  web: boolean;
  /** The absolute path of the file that declares the action. */
  source: string;
};

/**
 * Reads the runtime actions of the app config at `root` with aio's own loader, which merges the
 * `$include` files and resolves the `function` paths as `aio app build` does.
 *
 * @param root - The project root.
 *
 * @throws A {@link CommandError} If the app config is missing, declares its actions in another
 * shape or includes a file that can't be read.
 */
export async function readAppActions(root: string): Promise<AppAction[]> {
  const path = join(root, APP_CONFIG_PATH);
  let merged: Awaited<ReturnType<typeof coalesce>>;
  let config: v.InferOutput<typeof AppConfigSchema>;
  try {
    merged = await coalesce(path, { absolutePaths: true });
    config = parseOrThrow(AppConfigSchema, merged.config);
  } catch (error) {
    throw new CommandError(
      {
        code: "invalid-project-file",
        hint: `Fix ${APP_CONFIG_PATH}, then run the command again.`,
        message: `${APP_CONFIG_PATH} can't be read: ${stringifyError(error)}`,
      },
      { cause: error },
    );
  }

  const implementations = [
    { extension: "application", key: "application", ...config.application },
    ...Object.entries(config.extensions ?? {}).map(([id, extension]) => ({
      extension: id,
      key: `extensions.${id}`,
      ...extension,
    })),
  ];

  return implementations.flatMap(({ extension, key, runtimeManifest }) =>
    Object.entries(runtimeManifest?.packages ?? {}).flatMap(
      ([packageName, { actions }]) =>
        Object.entries(actions ?? {}).map(([name, action]) => ({
          extension,
          function: action.function || undefined,
          name,
          package: packageName,
          source:
            merged.includeIndex[
              `${key}.runtimeManifest.packages.${packageName}.actions.${name}`
            ]?.file ?? path,
          web: WEB_ACTION_VALUES.has(action.web),
        })),
    ),
  );
}
