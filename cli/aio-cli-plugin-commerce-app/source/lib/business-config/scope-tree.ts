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

import { describeScope, scopeResult } from "#lib/business-config/scopes";

import type { Scope } from "#lib/business-config/scopes";

/** The code of the root scope that holds the scopes synced from Commerce. */
const COMMERCE_SCOPE_CODE = "commerce";

/** How many spaces indent a scope under its parent. */
const INDENT = "  ";

/**
 * The lines that show a scope tree to people: each scope as `<level>:<code> (<label>)`, under its
 * parent and indented one step further.
 *
 * @param scopes - The roots of the scope tree.
 * @param depth - How deep in the tree the roots are, which sets their indent.
 *
 * @example
 * formatScopeTree(tree); // ["global (Global)", "commerce (Commerce)", "  website:base (Main Website)"]
 */
export const formatScopeTree: (
  scopes: readonly Scope[],
  depth?: number,
) => string[] = (scopes, depth = 0) =>
  scopes.flatMap((scope) => [
    `${INDENT.repeat(depth)}${describeScope(scope)}`,
    ...formatScopeTree(scope.children ?? [], depth + 1),
  ]);

/** A scope and its children, as a `--json` result names them. */
type ScopeTreeResult = ReturnType<typeof scopeResult> & {
  children: ScopeTreeResult[];
};

/** A scope as a `--json` result names it, with its children, an empty list for a leaf. */
export const scopeTreeResult: (scope: Scope) => ScopeTreeResult = (scope) => ({
  ...scopeResult(scope),
  children: (scope.children ?? []).map(scopeTreeResult),
});

/**
 * Counts the scopes synced from Commerce: the `commerce` root and every scope under it.
 *
 * @param scopes - The roots of the scope tree.
 *
 * @returns 0 when the tree has no Commerce scopes.
 */
export function countCommerceScopes(scopes: readonly Scope[]) {
  const root = scopes.find((scope) => scope.code === COMMERCE_SCOPE_CODE);
  const synced = root === undefined ? [] : [root];

  // The loop also visits the children it appends, so `synced` ends with every Commerce scope.
  for (const scope of synced) {
    synced.push(...(scope.children ?? []));
  }

  return synced.length;
}
