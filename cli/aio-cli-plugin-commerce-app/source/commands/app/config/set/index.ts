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

import { isDeepStrictEqual } from "node:util";

import { CommandError, commerceFlags } from "@adobe/aio-cli-lib-commerce";
import { multiselect, password, select, text } from "@clack/prompts";
import { Args } from "@oclif/core";
import * as v from "valibot";

import {
  BusinessConfigCommand,
  businessConfigFlags,
  previewTarget,
} from "#lib/business-config/command";
import { formatValue } from "#lib/business-config/fields";
import { describeScope, scopeResult } from "#lib/business-config/scopes";

import type { Field, Value } from "#lib/business-config/fields";

const BOOLEAN_VALUES = ["true", "false"];

// lib-config checks these formats only in a schema's defaults. Neither it nor the app's config
// action checks a value it saves.
const TEXT_FORMATS = new Map<string, v.GenericSchema<string>>([
  ["email", v.pipe(v.string(), v.email())],
  ["tel", v.pipe(v.string(), v.regex(/^\+?[0-9\s\-()]+$/u))],
  ["url", v.pipe(v.string(), v.url())],
]);

/**
 * Whether a text value is a value of the field's type: an email address, a phone number or a URL for a
 * field of that type, or empty, as lib-config allows for their defaults. Text of any other type is
 * valid.
 *
 * @param field - The field.
 * @param value - The value.
 */
function isValidText(field: Field, value: string) {
  const format = TEXT_FORMATS.get(field.type);
  return value === "" || format === undefined || v.is(format, value);
}

export default class ConfigSet extends BusinessConfigCommand<typeof ConfigSet> {
  public static override summary =
    "Set a value of the app's business configuration at a scope";

  public static override description =
    "Saves the value in the app deployed in the project's App Builder workspace, at the scope, global by default. Scopes below it inherit the value unless they have their own. The value is typed by the field: true or false for a boolean, an option's value for a list, one VALUE per option for a multiple list, and a URL, an email address or a phone number for a url, email or tel field. A VALUE of - reads one value from stdin, which keeps a secret out of the shell history. Without VALUE, a terminal asks for it, masked for a password. The app checks the value before it saves it. Exits with 0 and changes nothing when the scope already has that value. The instance's type, saas or paas, picks the fields; the instance is --instance, else the one the app project is associated with, else the saved default.";

  public static override examples = [
    "<%= config.bin %> <%= command.id %> <KEY> <VALUE>",
    "<%= config.bin %> <%= command.id %> <KEY> <VALUE> --scope <SCOPE> --dry-run",
  ];

  public static override args = {
    key: Args.string({ description: "The field's name.", required: true }),
    value: Args.string({
      description:
        "The value, or - to read it from stdin. Repeat it for each option of a multiple list.",
    }),
  };

  // Every word after KEY is a value of a multiple list. oclif's usage would mark KEY as repeated.
  public static override strict = false;
  public static override usage =
    "<%= command.id %> KEY [VALUE...] [--json] [--verbose] [--dry-run] [-i <instance>] [--scope <scope>]";

  public static override enableJsonFlag = true;
  public static override flags = {
    ...commerceFlags.json,
    ...commerceFlags.dryRun,
    ...businessConfigFlags,
  };

  public async run() {
    const [, ...given] = this.positionals;
    const words =
      given.length === 1 && given[0] === "-"
        ? [await this.input.read("value")]
        : given;
    this.input.require({ value: words.length > 0 ? words : undefined });

    const config = await this.readBusinessConfig(this.flags);
    const { scope } = config;
    const { key } = this.args;
    const { field, value: current } = this.findField(config, key);
    const value =
      words.length > 0
        ? this.parseValue(field, words)
        : await this.askValue(field, current?.value);
    const shown = field.type === "password" ? undefined : value;
    const isOwn =
      current?.origin.code === scope.code &&
      current.origin.level === scope.level;

    if (
      isOwn &&
      field.type !== "password" &&
      isDeepStrictEqual(current.value, value)
    ) {
      this.output.log.info(
        `${key} already has this value at ${describeScope(scope)}.`,
      );

      return {
        name: key,
        outcome: "unchanged" as const,
        scope: scopeResult(scope),
        value: shown,
      };
    }

    const { rows, target } = previewTarget(config);
    const valueRows =
      shown === undefined ? [] : [["Value", formatValue(shown)] as const];

    if (this.flags["dry-run"]) {
      return this.preview({
        changes: [
          {
            action: "set",
            id: key,
            resource: "config-value",
            rows: [...rows, ...valueRows],
            summary: `Would set ${key} at ${describeScope(scope)}.`,
          },
        ],
        note: "The value was only checked against the field's type. The app checks the rest when it saves it.",
        target,
      });
    }

    await this.output.spinner(`Setting ${key}`, async () => {
      await config.client.writeConfig(scope.id, [{ name: key, value }]);
    });
    this.output.log.success(`Set ${key} at ${describeScope(scope)}.`);
    this.output.receipt(key, [["Field", key], ...rows, ...valueRows]);

    return {
      name: key,
      outcome: "set" as const,
      scope: scopeResult(scope),
      value: shown,
    };
  }

  /**
   * Turns the words given as VALUE into the value of the field's type.
   *
   * @param field - The field.
   * @param words - The words after KEY.
   *
   * @throws A {@link CommandError} `invalid-input` If a word is not a value of the field, or a
   * field that takes one value got several.
   */
  private parseValue(field: Field, words: string[]) {
    const allowed =
      field.type === "boolean"
        ? BOOLEAN_VALUES
        : field.options?.map((option) => option.value);
    const invalid = words
      .filter((word) => allowed !== undefined && !allowed.includes(word))
      .map((word) => ({ allowed, input: "value", value: word }));

    if (invalid.length > 0) {
      throw this.input.invalid(invalid);
    }

    if (field.selectionMode === "multiple") {
      return words;
    }

    const [single] = words;

    if (words.length > 1 || single === undefined) {
      throw new CommandError({
        code: "invalid-input",
        exit: "usage",
        hint: "Quote a value that has spaces.",
        message: `${field.name} takes one value, not ${words.length}.`,
      });
    }

    if (field.type === "boolean") {
      return single === "true";
    }

    return this.checkText(field, single);
  }

  /**
   * Checks that text is a value of the field's type, such as a URL for a `url` field.
   *
   * @param field - The field.
   * @param value - The value.
   *
   * @throws A {@link CommandError} `invalid-input` If it is not.
   */
  private checkText(field: Field, value: string) {
    if (!isValidText(field, value)) {
      throw this.input.invalid([{ input: "value", value }]);
    }

    return value;
  }

  /**
   * Asks for the value with a prompt that fits the field: a choice for a boolean or a list, a
   * masked input for a password, and text otherwise.
   *
   * @param field - The field.
   * @param current - The value at the scope, which the prompt starts from.
   */
  private async askValue(field: Field, current: Value | undefined) {
    const message = `What is the value of ${field.label ?? field.name}?`;
    const options = field.options ?? [];

    if (field.type === "boolean") {
      return await this.input.ask("value", (io) =>
        select({
          ...io,
          initialValue: current === true,
          message,
          options: [
            { label: "true", value: true },
            { label: "false", value: false },
          ],
        }),
      );
    }

    if (field.selectionMode === "multiple") {
      return await this.input.ask("value", (io) =>
        multiselect({
          ...io,
          initialValues: Array.isArray(current) ? current : [],
          message,
          options,
          required: false,
        }),
      );
    }

    if (options.length > 0) {
      return await this.input.ask("value", (io) =>
        select({
          ...io,
          initialValue:
            current === undefined ? undefined : formatValue(current),
          message,
          options,
        }),
      );
    }

    if (field.type === "password") {
      return await this.input.ask("value", (io) =>
        password({ ...io, message }),
      );
    }

    const shown = current === undefined ? undefined : formatValue(current);
    const answer = await this.input.ask("value", (io) =>
      text({ ...io, defaultValue: shown, message, placeholder: shown }),
    );

    return this.checkText(field, answer);
  }
}
