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
import * as v from "valibot";

import {
  BusinessConfigCommand,
  businessConfigFlags,
} from "#lib/business-config/command";
import {
  FieldSchema,
  formatValue,
  ValueSchema,
} from "#lib/business-config/fields";
import { readAppConfig } from "#lib/project";

import type { Row } from "@adobe/aio-cli-lib-commerce/output";
import type { Field } from "#lib/business-config/fields";

/** What the options of a dynamic list show as in the app config, where a function lists them. */
const DYNAMIC_OPTIONS = "listed by the deployed app";

// A dynamic list's options and default are functions in the app config.
const LocalFieldSchema = v.object({
  ...FieldSchema.entries,
  default: v.optional(v.unknown()),
  env: v.optional(v.array(v.string())),
  options: v.optional(v.unknown()),
});

const LocalSchema = v.object({
  businessConfig: v.optional(
    v.object({ schema: v.optional(v.array(LocalFieldSchema), []) }),
    { schema: [] },
  ),
});

/** A field as the command shows it. A dynamic list from the app config has no options yet. */
type SchemaField = Omit<Field, "options"> & {
  env?: string[];
  options?: Field["options"] | null;
};

/**
 * The rows that describe a field to people: only the facts it has.
 *
 * @param field - The field.
 */
function describeField(field: SchemaField) {
  const rows: [string, string | undefined][] = [
    ["Label", field.label],
    [
      "Type",
      field.selectionMode === undefined
        ? field.type
        : `${field.type} (${field.selectionMode})`,
    ],
    [
      "Default",
      field.default === undefined || field.default === ""
        ? undefined
        : formatValue(field.default),
    ],
    [
      "Options",
      field.options === null
        ? DYNAMIC_OPTIONS
        : field.options?.map(({ value }) => value).join(", "),
    ],
    ["Required For", field.requiredFor?.join(", ")],
    ["Instance Types", field.env?.join(", ")],
    ["Description", field.description],
  ];

  return rows.filter(
    (row): row is [string, string] => row[1] !== undefined,
  ) satisfies Row[];
}

export default class ConfigSchema extends BusinessConfigCommand<
  typeof ConfigSchema
> {
  public static override summary =
    "Show the fields of the app's business configuration";

  public static override description =
    "Reads the schema from the app deployed in the project's App Builder workspace, with the options of dynamic lists as the deployed app lists them. The instance's type, saas or paas, picks the fields; the instance is --instance, else the one the app project is associated with, else the saved default. With --local, it reads the schema from app.commerce.config instead, every field with the instance types it applies to, and needs no login.";

  public static override examples = [
    "<%= config.bin %> <%= command.id %>",
    "<%= config.bin %> <%= command.id %> --local",
  ];

  public static override enableJsonFlag = true;
  public static override flags = {
    ...commerceFlags.json,
    instance: businessConfigFlags.instance,
    local: Flags.boolean({
      description:
        "Read the schema from app.commerce.config instead of the deployed app.",
      exclusive: ["instance"],
    }),
  };

  public async run() {
    let fields: SchemaField[];

    if (this.flags.local) {
      fields = await this.readLocalSchema();
    } else {
      const { schema } = await this.readBusinessConfig(this.flags);
      fields = schema;
    }

    for (const [index, field] of fields.entries()) {
      this.output.print(`${index === 0 ? "" : "\n"}${field.name}`);
      this.output.rows(describeField(field));
    }

    return { fields };
  }

  /** Reads the schema from the app config, with no options for a dynamic list. */
  private async readLocalSchema() {
    const config = v.parse(LocalSchema, await readAppConfig(this.projectRoot));

    return config.businessConfig.schema.map((field) => ({
      ...field,
      default: v.is(ValueSchema, field.default) ? field.default : undefined,
      options: v.is(FieldSchema.entries.options, field.options)
        ? field.options
        : null,
    }));
  }
}
