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

import { CommandError } from "@adobe/aio-cli-lib-commerce";
import { Flags } from "@oclif/core";

import { readWorkspace } from "#lib/aio/config";
import {
  createBusinessConfigClient,
  readActionUrls,
  toBusinessConfigError,
} from "#lib/business-config/api";
import {
  describeScope,
  findScopes,
  scopeResult,
} from "#lib/business-config/scopes";
import { BaseCommand } from "#lib/command";

import type { Command } from "@oclif/core";
import type { Workspace } from "#lib/aio/config";
import type { ResolvedInstance } from "#lib/aio/instance";
import type { Field } from "#lib/business-config/fields";
import type { Scope } from "#lib/business-config/scopes";

/** The `--scope` value of the global scope, the root of the scope tree. */
const GLOBAL_SCOPE = "global";

/** The flags every `config` command that reads the deployed app takes. */
export const businessConfigFlags = {
  instance: Flags.string({
    char: "i",
    description:
      "The instance whose type, saas or paas, picks the fields, given by its base URL, tenant id or alias.",
    helpValue: "<instance>",
  }),
  scope: Flags.string({
    default: GLOBAL_SCOPE,
    description:
      "The scope, given by its id, its code, or <level>:<code> when several scopes share the code.",
    helpValue: "<scope>",
  }),
};

/**
 * What a `--dry-run` of a change names as its target: the workspace's organization and the
 * instance whose fields the change is checked against, with the workspace and the scope for
 * scripts, and the rows people read under the change.
 *
 * @param target - The project's workspace, where the app is deployed, the instance, and the scope
 * the change is at.
 */
export function previewTarget({
  instance,
  scope,
  workspace,
}: {
  instance: ResolvedInstance;
  scope: Scope;
  workspace: Workspace;
}) {
  return {
    rows: [
      ["Workspace", workspace.workspaceName ?? workspace.workspaceId],
      ["Scope", describeScope(scope)],
    ] as const,
    target: {
      instance: {
        baseUrl: instance.baseUrl,
        name: instance.name,
        type: instance.type,
      },
      org: workspace.orgId,
      scope: scopeResult(scope),
      workspace: { id: workspace.workspaceId, name: workspace.workspaceName },
    },
  };
}

/**
 * Base class of the `config` commands, which read and change the business configuration of the
 * app deployed in the project's workspace.
 */
export abstract class BusinessConfigCommand<
  T extends typeof Command,
> extends BaseCommand<T> {
  // oclif's manifest reads the static flags only down to the first class without own statics.
  public static override baseFlags = BaseCommand.baseFlags;

  protected override mapError = toBusinessConfigError;

  /**
   * Resolves the instance the command acts on, and prints it as context unless `--instance` named
   * it.
   *
   * @param selector - What `--instance` names.
   * @param hint - Why the command needs an instance, for the error when none resolves.
   *
   * @throws A {@link CommandError} `missing-input` If no instance resolves.
   */
  protected async requireInstance(selector?: string, hint?: string) {
    const instance = await this.resolveInstance(selector);

    if (instance === null) {
      throw new CommandError({
        code: "missing-input",
        exit: "usage",
        hint,
        message: "No Commerce instance is associated with the app or selected.",
        next: [
          {
            command: ["aio", "commerce", "app", "associate"],
            label: "Associate the app with an instance",
          },
          {
            command: [...this.input.command, "--instance", "<INSTANCE>"],
            label: "Or name one",
          },
        ],
      });
    }

    this.printContext(instance);
    return instance;
  }

  /**
   * Creates the client of the business configuration actions of the app deployed in the
   * workspace, with the user's token.
   *
   * @param workspace - The project's workspace.
   */
  protected async openBusinessConfig(workspace: Workspace) {
    return createBusinessConfigClient({
      diagnostics: this.diagnostics,
      orgId: workspace.orgId,
      token: await this.readToken(),
      urls: await readActionUrls(),
    });
  }

  /**
   * Reads the business configuration of the app deployed in the project's workspace: the schema,
   * with the fields of the instance's type, and the values at the scope. It prints the instance as
   * context first, unless `--instance` named it.
   *
   * @param selectors - What `--instance` and `--scope` name. Without a scope, it reads the values
   * at the global scope.
   *
   * @returns The workspace, the instance, the client of the app's actions, the scope, the schema
   * and the values.
   * @throws A {@link CommandError} `missing-input` If no instance resolves, `scope-not-found` if
   * no scope matches the scope selector, or `invalid-input` if several do.
   */
  protected async readBusinessConfig(selectors: {
    instance?: string;
    scope?: string;
  }) {
    const workspace = readWorkspace();
    const instance = await this.requireInstance(
      selectors.instance,
      "The instance's type, saas or paas, picks the fields of the configuration.",
    );
    const client = await this.openBusinessConfig(workspace);

    return await this.output.spinner(
      "Reading the app's scope tree",
      async (phase) => {
        const tree = await client.readScopeTree();
        const selector = selectors.scope ?? GLOBAL_SCOPE;
        const [scope, ...others] = findScopes(tree, selector);

        if (others.length > 0) {
          throw this.input.invalid([
            {
              allowed: [scope, ...others].map(
                (match) => `${match.level}:${match.code}`,
              ),
              input: "scope",
              value: selector,
            },
          ]);
        }

        phase("Reading the app's business configuration");
        const { schema, values } = await client.readConfig(
          scope.id,
          instance.type,
        );

        return {
          client,
          instance,
          schema,
          scope,
          values: values.config,
          workspace,
        };
      },
    );
  }

  /**
   * Finds the field the `<key>` argument names, and its value at the scope.
   *
   * @param config - What {@link readBusinessConfig} read.
   * @param key - The field's name.
   *
   * @throws A {@link CommandError} `invalid-input` If the schema has no such field, with the
   * fields it has.
   */
  protected findField<V extends { name: string }>(
    { schema, values }: { schema: Field[]; values: V[] },
    key: string,
  ) {
    const field = schema.find(({ name }) => name === key);

    if (field === undefined) {
      throw this.input.invalid([
        { allowed: schema.map(({ name }) => name), input: "key", value: key },
      ]);
    }

    return { field, value: values.find(({ name }) => name === key) };
  }
}
