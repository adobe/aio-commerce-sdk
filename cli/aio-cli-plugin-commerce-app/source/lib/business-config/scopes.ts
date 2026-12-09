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
import * as v from "valibot";

import type { Input } from "@adobe/aio-cli-lib-commerce";

/** The origin level of a value that comes from the schema's default. */
const DEFAULT_ORIGIN_LEVEL = "system";

const UuidSchema = v.pipe(v.string(), v.uuid());

/** A scope as the config action names it: its id, code and level. */
const ScopeRefSchema = v.object({
  code: v.string(),
  id: v.string(),
  level: v.string(),
});

/** A scope of the app's scope tree. */
export type Scope = v.InferOutput<typeof ScopeRefSchema> & {
  label: string;
  children?: Scope[];
};

/** A scope of the app's scope tree, as the `scope-tree` action returns it. */
export const ScopeSchema: v.GenericSchema<Scope> = v.object({
  ...ScopeRefSchema.entries,
  children: v.optional(v.array(v.lazy(() => ScopeSchema))),
  label: v.string(),
});

/** A scope as a `--json` result names it, without its children. */
export function scopeResult({ code, id, label, level }: Scope) {
  return { code, id, label, level };
}

/** The `--scope` value that names a scope: its code, after its level when they differ. */
function scopeSelector({ code, level }: { code: string; level: string }) {
  return level === code ? code : `${level}:${code}`;
}

/**
 * Finds the scopes a `--scope` value names in the scope tree: the scope with that id when the value
 * is a UUID, else every scope with that code, else the scope that `<level>:<code>` names.
 *
 * @param scopes - The roots of the scope tree.
 * @param selector - The `--scope` value.
 *
 * @returns The matching scopes, several when a code is used at several levels.
 * @throws A {@link CommandError} `scope-not-found` If no scope matches, with every scope of the
 * tree in its rows and in `details.scopes`.
 *
 * @example
 * findScopes(tree, "default"); // the website and the store view whose code is "default"
 * findScopes(tree, "website:default"); // only the website
 */
export function findScopes(scopes: readonly Scope[], selector: string) {
  const all = [...scopes];

  // The loop also visits the children it appends, so `all` ends with every scope of the tree.
  for (const scope of all) {
    all.push(...(scope.children ?? []));
  }

  const separator = selector.indexOf(":");
  const byCode = all.filter((scope) => scope.code === selector);
  let matches = byCode;

  if (v.safeParse(UuidSchema, selector).success) {
    matches = all.filter((scope) => scope.id === selector);
  } else if (byCode.length === 0 && separator !== -1) {
    const level = selector.slice(0, separator);
    const code = selector.slice(separator + 1);
    matches = all.filter(
      (scope) => scope.level === level && scope.code === code,
    );
  }

  const [first, ...rest] = matches;

  if (first === undefined) {
    throw new CommandError({
      code: "scope-not-found",
      details: { scopes: all.map(scopeResult) },
      exit: "not-found",
      hint: "Pass one of these scopes to --scope.",
      message: `The app has no scope ${selector}.`,
      rows: all.map((scope) => [scopeSelector(scope), scope.label]),
    });
  }

  const found: [Scope, ...Scope[]] = [first, ...rest];
  return found;
}

/**
 * Finds the one scope of the tree that the `--scope` value names, as {@link findScopes} does.
 *
 * @param scopes - The roots of the scope tree.
 * @param selector - The `--scope` value.
 * @param input - The command's input, for the error of a value that names several scopes.
 *
 * @throws A {@link CommandError} `scope-not-found` If no scope matches, or `invalid-input` with
 * the `<level>:<code>` of each match if several do.
 */
export function findScope(
  scopes: readonly Scope[],
  selector: string,
  input: Input,
) {
  const [scope, ...others] = findScopes(scopes, selector);

  if (others.length > 0) {
    throw input.invalid([
      {
        allowed: [scope, ...others].map(
          (match) => `${match.level}:${match.code}`,
        ),
        input: "scope",
        value: selector,
      },
    ]);
  }

  return scope;
}

/** How a scope shows to people: the `--scope` value that names it, then its label. */
export function describeScope(scope: Scope) {
  return `${scopeSelector(scope)} (${scope.label})`;
}

/**
 * Where a value at a scope comes from, as people read it: `this scope`, `default` for the schema's
 * default, or the `--scope` value of the parent scope.
 *
 * @param origin - The value's origin.
 * @param scope - The scope the value was read at.
 */
export function describeOrigin(
  origin: { code: string; level: string },
  scope: Scope,
) {
  if (origin.code === scope.code && origin.level === scope.level) {
    return "this scope";
  }

  return origin.level === DEFAULT_ORIGIN_LEVEL
    ? "default"
    : scopeSelector(origin);
}
