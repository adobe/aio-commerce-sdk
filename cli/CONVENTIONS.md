# aio commerce CLI conventions

The contract between the two plugins of the new `aio commerce` CLI:

- the facade, `@adobe/aio-cli-plugin-commerce` (repository `adobe-commerce/aio-cli-plugin-commerce`), with the `aio commerce instance ...` commands;
- the app plugin, `@adobe/aio-cli-plugin-commerce-app` (this repository, `cli/aio-cli-plugin-commerce-app`), with the `aio commerce app ...` commands.

There is no shared package and no call between the plugins: each plugin has its own base command that applies these rules, and the only shared state is the global instance default in aio's config (section 7).

Read it before you add or change a command in either plugin, and change it here, not in a copy, when a rule changes.

## 1. `--json`

A command gets `--json` when its result is something a script uses next: data for reads, or what an operation produced (an id, a run, a plan, a final status, a dry-run preview). A command whose only result is "done" does not get it: `app init`, `app setup`, `app config encryption setup`, `app config encryption doctor` (its exit code is the result), the hidden hook commands. Each command opts in with oclif's `static enableJsonFlag = true`; `run()` returns the result that is printed.

## 2. Exit codes and errors

| Code | Meaning |
| --- | --- |
| 0 | The state the user asked for holds: done now, or already true (`already-current`, `already-unassociated`, associated to the same instance, key already set). A status read that shows a run still in progress is also 0. |
| 1 | Failed, or the state differs from what the request needs (`not-associated`, `not-installed`, associated to a different instance, `plan-blocked`, `stale-plan`, a run that ended `failed`, network, CAMS or auth failures). |
| 2 | Usage: a bad or missing flag, or a required input missing with no terminal to prompt in. |
| 3 | Not found: the instance, extension or run does not exist. |
| 4 | Not ready: `--follow` reached `--timeout` before the operation finished. The remote operation keeps going. |

- Every error sets its exit code explicitly; nothing relies on oclif's default (2).
- A start that finds another run in progress adopts it, as the SPA does: exit 0 with that run's id, and `--follow` follows it.
- Under `--json`, stdout holds exactly one JSON document: the result, or `{ "error": { "code", "message", "hint"? } }`. The base command overrides `toErrorJson` so the shape stays fixed. `code` is kebab-case; CAMS codes pass through unchanged and the CLI's own codes use the same style. Codes are documented. Never a stack trace, token or credential.
- Without `--json`, a human error goes to stderr: the message, then the hint on its own line. clack's `log` functions take an `output` stream, so the base command passes `process.stderr` for errors.
- With `--json`, a "nothing to do" result says what happened, e.g. `{ "kind": "already-current", "version": "2.1.0" }`.

## 3. Where the shared code lives

Nowhere shared. This document is the contract. Each plugin's base command applies it: the error shape and exit code on a throw, and the `--json` output. Neither plugin imports from the other.

## 4. Interactivity

- A command prompts only when stdin and stdout are both TTYs, `--json` is off and the `CI` environment variable is unset.
- Prompts only fill a missing required input (e.g. the instance selector) or confirm a destructive step (`instance delete`, `app unassociate start`, `app config delete`). `-y` accepts confirmations only, never missing input or browser authorization.
- No terminal and a missing input: exit 2, `missing-input`, the hint names the flag. No terminal and no `-y` on a destructive step: exit 2, `confirmation-required`, the hint says to add `-y` after checking with `--dry-run`. The confirmation shows the same summary as the dry-run (org, instance id and name).
- Ctrl-C at a prompt: exit 130, no error output.
- Prompts use `@clack/prompts` in both plugins: `autocomplete` for selectors such as the instance selector (it filters as you type), `confirm` for confirmations.

## 5. Long-running operations

- One flag, `--follow` (no short form; `-f` often means `--force`), on every command that starts or reads an asynchronous operation: the `start` commands, `instance create`, `instance delete`, and the `status` commands.
- Without `--follow`, a start returns as soon as the run has begun (exit 0, run id in `--json`), and a status command reads the state once.
- With `--follow`, the command follows until a final state: success exits 0, failure exits 1 with the run's error as `code` and `hint`.
- `--timeout <duration>` (`90s`, `20m`, `1h`), default 5 minutes (CAMS operations finish in under a minute), applies to every command with `--follow`. A timeout is a result, not an error: exit 4, and `--json` prints the latest state with the run id. The human hint shows the `status <run-id> --follow` command to continue. The remote operation keeps going.
- Ctrl-C during `--follow`: exit 130, the run id on stderr.
- Progress: a clack spinner with status changes in the terminal. `--json` prints only the final document. For CAMS runs, polling every 2 s and stopping after 10 failures in a row.

## 6. `--dry-run`

- On every command that changes remote state or the CLI's own context: `instance create`, `instance delete`, `instance use`, `app associate`, the `start` commands, `app config set` and `delete`, `app config encryption setup`. Not on `app init` and `app setup`.
- It runs every read and check the real command would (resolve the instance, auth, read the association, validate input) and stops before the first change. It only makes calls that change nothing on the service.
- Exit codes are the same as a real run: 0 when the command would go ahead, 1, 2 or 3 when a check fails. It never asks for confirmation.
- The terminal output starts with the target (org, instance id and name), then what would change. A command that only changes local files names the file instead of an org and instance. With `--json`: `{ "dryRun": true, "target": { "org", "instance": { "id", "name" } }, "changes": [ { "action", "resource", "id"? } ] }`. When the service did not validate the request, the human output says the preview was only checked locally.
- A lifecycle `preview` is not a dry-run: it may store a plan on the service.

## 7. Instance selection

- Order: explicit `--instance`, then the current workspace's association, then the global default. Never guess; a stale or inaccessible instance is an error, not a reason to switch.
- The IMS org is always the org logged in to the aio CLI. Tokens always come from `@adobe/aio-lib-ims` (`getToken` on the current context, else `cli`); the plugins never implement a login. On a terminal, a missing login starts aio's browser login, as `aio app deploy` does. In CI, `@adobe/aio-lib-ims-oauth` refuses an interactive login (`IMSOAUTHCLI_LOGIN_CI_ERROR`, detected with `ci-info`); the base command maps that to exit 1, `not-logged-in`, with a hint about server-to-server credentials.
- CI authenticates with `adobe/aio-apps-action`'s `oauth_sts` step, which puts a server-to-server token in the `cli` context (`AIO_IMS_CONTEXTS_CLI_ACCESS__TOKEN_TOKEN`), plus the project's `AIO_PROJECT_*` variables. CAMS accepts these credentials. The action records the token as expiring 30 minutes after it is generated, so docs say to run `oauth_sts` close to the steps that use it.
- Creating and deleting CCM instances in CI is not supported.
- The global default lives in aio's config through `@adobe/aio-lib-core-config`: `commerce.instance.url` (base URL) and `commerce.instance.env` (`paas` or `saas`), which CAMS needs as `x-ac-url` and `x-ac-env`. The key paths may still change. The facade writes them (`instance use`); the app plugin reads them directly. There are no hidden commands and no calls between the plugins.
- Lifecycle commands (`install`, `upgrade`, `unassociate`, and `doctor`'s live checks) take the association as the source of truth. An explicit `--instance` must match it (mismatch: exit 1). They never fall back to the global default.
- `app associate` uses `--instance`, then the global default; it skips the association step. Its `--dry-run` calls `POST /v1/extensions/association/preview`, which writes nothing, so the service validates it.
- `instance use` always shows the selector without `--instance` and never touches the association. `instance where` only reads the stored default. Both belong to the facade.

## 8. Output

- Everything a person reads goes through `@clack/prompts`: prompts, `log.info/success/warn/error/step`, `spinner` for `--follow` progress, `note`. consola is not used in the plugins.
- Diagnostics go through tslog, on stderr, only with `--verbose` or `DEBUG`. tslog masks secret keys (`token`, `apiKey`, `clientSecret` and similar) in every line.
- With `--json` the base command never calls clack: no prompts, no spinner, no human lines. stdout holds only the JSON document; tslog stays on stderr.
