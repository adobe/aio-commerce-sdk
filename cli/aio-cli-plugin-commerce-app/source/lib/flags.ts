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

import { Flags } from "@oclif/core";

const EXTENSION_POINT_DESCRIPTION =
  "Update only this extension point, such as commerce/extensibility/1, and the shared files. Every extension point by default.";

/** The `--extension-point` flag of commands run by hand; hooks use {@link hookExtensionPointFlag}. */
export const extensionPointFlag = Flags.string({
  description: EXTENSION_POINT_DESCRIPTION,
  helpValue: "<id>",
});

/** `--extension-point` of a hook, which App Builder sets through `EXTENSION`. */
export const hookExtensionPointFlag = Flags.string({
  description: EXTENSION_POINT_DESCRIPTION,
  env: "EXTENSION",
  helpValue: "<id>",
});

/** `--instance` of a command that picks the instance to associate. */
export const instanceFlag = Flags.string({
  char: "i",
  description: "The instance's base URL, tenant id or alias.",
  helpValue: "<instance>",
});

/** `--instance` of a command that acts on the associated instance, which the flag only checks. */
export const associatedInstanceFlag = Flags.string({
  char: "i",
  description:
    "Fail unless the app is associated with this instance, given by its base URL, tenant id or alias.",
  helpValue: "<instance>",
});

/** `--workspace` and `--extension`, which name the app a lifecycle command acts on. */
export const appFlags = {
  extension: Flags.string({
    description:
      "Act on the app with this App Management extension id, as aio commerce instance apps lists it. The instance comes from --instance, else the saved one.",
    // One side declares it, so oclif reports the pair once.
    exclusive: ["workspace"],
    helpValue: "<id>",
  }),
  workspace: Flags.string({
    description:
      "Act on the app of this App Builder workspace id. In an app project, it must be the project's workspace.",
    helpValue: "<id>",
  }),
};
