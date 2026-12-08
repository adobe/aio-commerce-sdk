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
import { Args } from "@oclif/core";

import {
  BusinessConfigCommand,
  businessConfigFlags,
} from "#lib/business-config/command";
import { scopeResult } from "#lib/business-config/scopes";

export default class ConfigGet extends BusinessConfigCommand<typeof ConfigGet> {
  public static override summary =
    "Print one value of the app's business configuration at a scope";

  public static override description =
    "Reads the value from the app deployed in the project's App Builder workspace and prints it alone, each value of a multiple list on its own line. A password value prints masked. The scope is global by default. The instance's type, saas or paas, picks the fields; the instance is --instance, else the one the app project is associated with, else the saved default.";

  public static override examples = [
    "<%= config.bin %> <%= command.id %> <KEY>",
    "<%= config.bin %> <%= command.id %> <KEY> --scope <SCOPE> --json",
  ];

  public static override args = {
    key: Args.string({ description: "The field's name.", required: true }),
  };

  public static override enableJsonFlag = true;
  public static override flags = {
    ...commerceFlags.json,
    ...businessConfigFlags,
  };

  public async run() {
    const config = await this.readBusinessConfig(this.flags);
    const { value } = this.findField(config, this.args.key);
    const values = value === undefined ? [] : [value.value].flat();

    for (const line of values) {
      this.output.print(String(line));
    }

    return {
      name: this.args.key,
      origin: value?.origin ?? null,
      scope: scopeResult(config.scope),
      value: value?.value ?? null,
    };
  }
}
