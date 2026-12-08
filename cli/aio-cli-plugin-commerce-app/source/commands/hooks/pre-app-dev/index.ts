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

import { writeDotEnv } from "@adobe/aio-cli-lib-commerce/project";

import { BaseCommand } from "#lib/command";
import { hookExtensionPointFlag } from "#lib/flags";

export default class PreAppDev extends BaseCommand<typeof PreAppDev> {
  public static override hidden = true;
  public static override summary =
    "Prepare the app project for aio app dev, from the pre-app-dev hook";

  public static override description =
    "Sets NODE_ENV=development in .env, so the web build bundles React for development after a build set it to production.";

  public static override flags = { "extension-point": hookExtensionPointFlag };

  public async run() {
    await writeDotEnv(this.projectRoot, { NODE_ENV: "development" });
  }
}
