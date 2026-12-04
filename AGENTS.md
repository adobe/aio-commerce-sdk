# `@adobe/aio-commerce-sdk` Monorepo

## Codebase

### Project Structure

- pnpm monorepo managed with Turborepo; workspace packages in `packages/`, `packages-private/`, `configs/`, `turbo/`
- `packages/aio-commerce-sdk` — meta-package that re-exports all public libraries
- `packages/aio-commerce-lib-*` — individual public libraries (api, app, auth, config, core, events, webhooks)
- `packages-private/` holds the internal utilities that aren't published to npm (test-utils). Published code must never import them: nothing bundles them into the build output
- Runtime code shared by several SDK libraries but not meant for SDK users goes in `@adobe/aio-commerce-lib-core` under `internal/*`; see `packages/aio-commerce-lib-core/docs/internal/README.md`
- `scripts/` (`@aio-commerce-sdk/scripts`) — workspace-wide scripting utilities (e.g. prepack/postpack hooks); private, not published
- Each package is self-contained: its own `package.json`, `tsconfig.json`, tests, and build output in `dist/`

### Commands

- `pnpm test` — run all tests (Vitest, with coverage)
- `pnpm typecheck` — TypeScript type-check across all packages
- `pnpm build` — build all packages via Turborepo
- `pnpm lint` — lint with Biome
- `pnpm check:ci` — runs automatically on commit via lint-staged
- Run scoped: `pnpm --filter @adobe/aio-commerce-lib-core test`
- Clear Turbo cache: `pnpm clean:turbo` (run before build if cached results look stale)
- Clean build artifacts: `pnpm clean:dist` — removes all `dist/` folders; `pnpm clean:all` — full reset (dist + node_modules)

### Testing

- Test framework: Vitest
- Tests live in `test/unit/` and `test/integration/` within each package; fixtures in `test/fixtures/`
- HTTP mocking: msw
- Run all: `pnpm test`; scoped: `pnpm --filter <package> test`

### Code Style

- Linter/formatter: Biome (replaces ESLint + Prettier)
- Validation: valibot
- HTTP client: ky
- TypeScript strict mode; run `pnpm typecheck` to verify
- Auto-fixed on commit via lint-staged (`pnpm check:ci`)

### Package Conventions

- Source is ESM only (`import/export`); build output ships both ESM and CJS (generated automatically by TSDown — don't modify format settings)
- Build tool: TSDown; each package has a `tsdown.config.ts` extending `baseConfig` from `@aio-commerce-sdk/config-tsdown` via `mergeConfig`
- New packages are scaffolded manually (interactive): `pnpm turbo gen create-package`
- Every new package needs a matching entry in `.github/labeler-config.yml` so PRs touching it get labeled automatically — the `create-package` generator does not do this for you
- Public packages: `@adobe/` scope (`"private": false`); internal: `@aio-commerce-sdk/` scope (`"private": true`)
- Monorepo-local deps use `workspace:*`; third-party deps shared across multiple packages use `catalog:` (defined in `pnpm-workspace.yaml`)
- Every public package must declare `"sideEffects"` in `package.json`: `false` if no side effects, or an array of files that do have side effects
- `package.json` has two exports configs: `exports` (source paths, for local dev) and `publishConfig.exports` (dist paths, for consumers)
- Format code and Markdown with `pnpm format` (Biome)

## Workflow

### Files

- Every source file **that supports comments** needs to include the following header, where <current_year> is the current calendar year.

  ```ts
  /*
   * Copyright <current_year> Adobe. All rights reserved.
   * This file is licensed to you under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License. You may obtain a copy
   * of the License at http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software distributed under
   * the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR REPRESENTATIONS
   * OF ANY KIND, either express or implied. See the License for the specific language
   * governing permissions and limitations under the License.
   */
  ```

### Documentation

Each package has its own documentation under a `docs` folder (except for the meta-package). This includes a general `usage.md` guide and an auto-generated API reference produced by Typedoc (`pnpm run docs`) from the JSDoc comments in the source. When making changes, follow these rules:

- Document only the public interface; internal helpers MUST NOT appear in `usage.md`. Internal helpers may still carry JSDoc (and this is preferred), unless the symbol is self-explanatory or trivially obvious. Documenting functions and their purpose helps future maintainers understand what a function does without having to trace it through the codebase.
- Never edit the auto-generated API reference by hand — any changes will be wiped out on regeneration.
- Never regenerate the API reference in PRs. It clutters the diff and complicates review; we regenerate it before publishing.
- Never use emojis of any kind in public documentation.
- Write each paragraph of `usage.md` and other Markdown docs on a single line. Don't hard-wrap prose at a fixed width.
- When a change alters what a developer calls, configures or sees, update the README (if applicable), `usage.md` (along with any supporting docs when documentation is fragmented across files), and the API reference (updated indirectly via JSDoc). Internal changes that leave the public interface as it was need no documentation updates.
- Document all public APIs with proper JSDoc. Use `@example` for non-obvious usage, and keep comments concise — don't restate what the types already convey.

#### Comments

For source code comments, follow these rules:

- Never use inline comments to explain the WHAT or the HOW — only the WHY, and only when necessary. Avoid over-documenting with innecessary implementation details (e.g "This function works this way because the returned result of that other function is X instead of Y).
- JSDoc describes WHAT, inline comments describe WHY. They're opposites — don't mix them up.
- Don't let documentation go stale (e.g. a `@param` left behind after the parameter was removed). Audit this actively, not only when touching the surrounding code.
- Don't justify changes in JSDoc, even for internal helpers. Rationale behind a decision belongs either as an inline comment in the code or in the PR description — not in JSDoc.

### Commits

- Keep commit messages terse (e.g. `fix auth token refresh`)

### Branches

- Prefix with the Jira ticket (e.g. `CEXT-1234/short-description`)

### Git push

- Always run `pnpm test` and `pnpm typecheck` before pushing (`pnpm check:ci` already runs on commit via lint-staged)
- Always ask before pushing code

### Pull requests

- Always ask before creating a PR
- Prefix the PR title with the Jira ticket (e.g. `CEXT-1234: short description`)
- Always follow `.github/PULL_REQUEST_TEMPLATE.md` when writing PR descriptions

### Specs

- Specs live in `specs/features/`, named with the Jira ticket prefix (e.g. `CEXT-6138-capability-discovery.md`)
- Use `specs/features/_template.md` as the starting point
- See `specs/conventions.md` for when a spec is required and authoring guidelines

### Agentic Tooling

Agentic tooling lives under `plugins/`. Each subdirectory is a self-contained plugin with its own root `plugin.json` ([Agent Plugins](https://agent-plugins.org)) and installable content (skills, MCP configs, etc.). Client manifests are built from `plugin.json` in `adobe/skills`, not committed here.

When making changes to the SDK that affect a plugin's domain (e.g. changes to config schemas, CLI flags, installation APIs), update the relevant plugin content in the same PR. Plugin content must stay in sync with the SDK it describes — stale plugin content is treated the same as stale documentation.

### Internal entrypoints

The `@adobe/aio-commerce-lib-core/internal/*` entrypoints are published but are not part of the public API. A change to them must:

- Update every consumer in the same PR, since they carry no semver guarantee
- Keep one subpath per module, free of top-level side effects, with its module documentation marked `@internal`
- Stay out of `usage.md`, the README and the API reference of every package except the dedicated internal docs of lib-core
- Not get `BREAKING.md` entries or major bumps for changes that only affect internal entrypoints

### Breaking changes

Each package that has deprecated symbols or planned breaking changes maintains a `BREAKING.md` in its root. Keep it in sync:

- Any time you add a `@deprecated` JSDoc tag to a public symbol, add a corresponding entry under `[Unreleased] > Deprecated` in the package's `BREAKING.md` — include the symbol being deprecated, its replacement, and why it was deprecated. Non-exported symbols do not qualify, even if tagged `@deprecated`.
- Any time a breaking change is planned but deferred (e.g. pending a future major), document it under `[Unreleased] > Breaking Changes (planned)` with enough context for consumers to prepare: what changes, why, and what they will need to update.
- Create `BREAKING.md` if it does not exist yet in the package.

### Changesets

- Every code change that requires a release must include a changeset (test-only changes do not need one). A fix to work that hasn't been released yet, or an internal change a developer can't observe, needs no changeset either
- Keep one changeset per change. Its message lands in the CHANGELOG of every package it lists, so it must read true for each of them. When one change affects several packages in different ways, write a separate changeset for each package, or for each group of packages the same message describes
- Changesets ignores the private packages that published packages use to build or test. Never name one in a changeset. Put the changeset on the published packages the change affects. Add a new package of this kind to `ignore` with version `0.0.0`. The Commerce plugins are private but released, so changesets do name them
- Create one with `pnpm changeset add --empty`, then edit the generated `.changeset/<name>.md` file
- Changeset messages must be user-facing and concise — describe what the developer can now do or what changed for them, not what the implementation does internally; start with a capital letter and end with a period
- Don't repeat the package's own name in its changeset message — it's redundant with the CHANGELOG file/header the message lands in (e.g. write "Release the first stable version." not "`@adobe/aio-commerce-lib-admin-ui` is now stable and released as 1.0.0."). Naming a _different_ package is fine when explaining why a dependent bumped (e.g. a meta-package changeset that references the library it re-exports)
- Derive the bump type from semver rules:
  - `patch` — bug fixes, no API surface change
  - `minor` — additive non-breaking changes (new exports, new optional fields, enriched responses)
  - `major` — breaking changes (removed exports, required fields added to input/write types, renamed types)
- If the bump type is ambiguous, ask before proceeding
- Major changesets must include migration guidance in the changeset body: a link to an external migration guide if one exists, or inline before/after code snippets otherwise
- When a package receives a major bump, also include `packages/aio-commerce-sdk` in the same changeset with a major bump — it re-exports every public library and must version in lockstep
- Before each commit, check if the changeset message still accurately describes the change
