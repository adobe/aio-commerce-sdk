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

import { BaseCommand } from "#base/command";
import { hookExtensionFlag } from "#base/flags";
import { setNodeEnv } from "#project/hooks";

export default class PreAppRun extends BaseCommand<typeof PreAppRun> {
  public static override hidden = true;

  public static override summary =
    "Prepare the project for `aio app run`. The pre-app-run hook runs it.";

  public static override description =
    "Sets NODE_ENV=development in .env, so the web build bundles React for development after a build set it to production.";

  public static override flags = { extension: hookExtensionFlag };

  public async run() {
    await setNodeEnv(this.projectRoot, "development");
  }
}
