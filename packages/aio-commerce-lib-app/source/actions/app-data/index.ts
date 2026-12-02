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

import { router } from "./router";

import type { BusinessConfigSchema } from "@adobe/aio-commerce-lib-config";
import type { RuntimeActionParams } from "@adobe/aio-commerce-lib-core/params";

/** The handler method for the `app-data` action. */
export const appDataRuntimeAction = router.handler();

/** The arguments of {@link createAppDataRuntimeAction}. */
export type AppDataActionFactoryArgs = {
  /** The business configuration schema of the app, required to restore configuration values. */
  configSchema?: BusinessConfigSchema;
};

/**
 * Factory to create the route handler for the `app-data` action with the app configuration.
 * @param args - The arguments required to create the runtime action.
 */
export const createAppDataRuntimeAction =
  (args: AppDataActionFactoryArgs) => (params: RuntimeActionParams) =>
    appDataRuntimeAction(
      args.configSchema
        ? { ...params, configSchema: args.configSchema }
        : params,
    );
