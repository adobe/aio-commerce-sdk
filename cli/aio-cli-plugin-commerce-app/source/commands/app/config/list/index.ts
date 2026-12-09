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

import {
  BusinessConfigCommand,
  businessConfigFlags,
} from "#lib/business-config/command";
import { formatValue } from "#lib/business-config/fields";
import { describeOrigin, scopeResult } from "#lib/business-config/scopes";

export default class ConfigList extends BusinessConfigCommand<
  typeof ConfigList
> {
  public static override aliases = ["commerce:app:config:ls"];

  public static override summary =
    "List the values of the app's business configuration at a scope";

  public static override description =
    "Reads the values from the app deployed in the project's App Builder workspace, each with where it comes from: the scope itself, a parent scope, or the schema's default, in the order the schema declares the fields. Password values show masked. The scope is global by default. The instance's type, saas or paas, picks the fields; the instance is --instance, else the one the app project is associated with, else the saved default.";

  public static override examples = [
    "<%= config.bin %> <%= command.id %>",
    "<%= config.bin %> <%= command.id %> --scope <SCOPE>",
  ];

  public static override enableJsonFlag = true;
  public static override flags = {
    ...commerceFlags.json,
    ...businessConfigFlags,
  };

  public async run() {
    const { schema, scope, values } = await this.readBusinessConfig(this.flags);
    const order = new Map(schema.map((field, index) => [field.name, index]));
    // The app answers the values with an origin first; people read them as the schema declares.
    const sorted = values.toSorted(
      (a, b) =>
        (order.get(a.name) ?? order.size) - (order.get(b.name) ?? order.size),
    );

    this.output.table(
      ["NAME", "FROM", "VALUE"],
      sorted.map(({ name, origin, value }) => [
        name,
        describeOrigin(origin, scope),
        formatValue(value),
      ]),
    );

    return { scope: scopeResult(scope), values: sorted };
  }
}
