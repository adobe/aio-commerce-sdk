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

import { commerceFlags } from "@adobe/aio-cli-lib-commerce";
import { Flags } from "@oclif/core";

/** `--instance`, the instance the command sends its request to. */
export const instanceFlag = Flags.string({
  char: "i",
  description: "The instance's base URL, tenant id or alias.",
  helpValue: "<instance>",
});

/** `--store-view`, the store view the request is for. */
export const storeViewFlag = Flags.string({
  description:
    "The code of the store view the request is for, such as default.",
  helpValue: "<code>",
});

/** `--header`, the headers the user adds to the request. */
export const headerFlag = Flags.string({
  char: "H",
  description:
    "A request header, as NAME:VALUE. Repeat it to send more. It replaces a header the command sets, Authorization included.",
  helpValue: "<header>",
  multiple: true,
});

/** `--timeout`, how long the command waits for each answer, in milliseconds: 15s by default. */
export const timeoutFlag = commerceFlags.requestTimeout(15_000).timeout;
