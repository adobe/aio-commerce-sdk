# @adobe/aio-cli-plugin-commerce-app

An oclif plugin for the `aio` CLI that owns the `aio commerce app` commands. The `@adobe/aio-cli-plugin-commerce` plugin aggregates it under the `commerce` topic.

## Commands

Every command runs in an app project: the nearest folder, from the working directory up, that has an `app.commerce.config` file. It reads that folder's `.aio` and `.env` files, so it works from any subfolder of the project.

| Command | What it does |
| --- | --- |
| `aio commerce app config encryption setup [--dry-run]` | Writes a new `AIO_COMMERCE_CONFIG_ENCRYPTION_KEY` to the `.env` file at the project root. Exits with 0 and changes nothing when the key is already set, in that file or in the environment. |
| `aio commerce app config encryption doctor` | Checks that `AIO_COMMERCE_CONFIG_ENCRYPTION_KEY`, from the environment or else from that `.env` file, is 64 hex characters. |
| `aio commerce app associate [--instance <base-url> --instance-env <paas\|saas>] [--dry-run] [--json]` | Associates the project's App Builder workspace with a Commerce instance: `--instance`, else the global default that `aio commerce instance use` selects. Exits with 0 when the workspace is already associated with that instance. |
| `aio commerce app install [PLAN-ID] [--follow] [--timeout <duration>] [--instance <base-url>] [--json]` | Starts the installation with `PLAN-ID`, else with the plan of a new preview, or without a plan when the app has none. |
| `aio commerce app install preview [--instance <base-url>] [--json]` | Asks the app for an installation plan without starting it. |
| `aio commerce app install status [RUN-ID] [--follow] [--timeout <duration>] [--instance <base-url>] [--json]` | Shows `RUN-ID`, else the newest installation run. |
| `aio commerce app upgrade [PLAN-ID] [--follow] [--timeout <duration>] [--instance <base-url>] [--json]` | Starts the upgrade with `PLAN-ID`, else with the plan of a new preview. |
| `aio commerce app upgrade preview [--instance <base-url>] [--json]` | Asks the app for an upgrade plan to the deployed version without starting it. The service records that an upgrade is available. |
| `aio commerce app upgrade status [RUN-ID] [--follow] [--timeout <duration>] [--instance <base-url>] [--json]` | Shows `RUN-ID`, else the latest upgrade run. |
| `aio commerce app unassociate [PLAN-ID] [--no-follow] [--timeout <duration>] [-y] [--instance <base-url>] [--json]` | Uninstalls the app with `PLAN-ID`, the plan of a new preview or no plan, follows the run and then removes the association. Running it again finishes an unassociation that stopped halfway. |
| `aio commerce app unassociate preview [--instance <base-url>] [--json]` | Asks the app for an uninstallation plan without starting it. |
| `aio commerce app unassociate status [RUN-ID] [--follow] [--timeout <duration>] [--instance <base-url>] [--json]` | Shows `RUN-ID`, else the newest uninstallation run. Once the association is removed, it reports `{ "kind": "unassociated" }`. |
| `aio commerce app doctor [--instance <base-url>] [--json]` | Checks that a workspace is selected, aio is logged in, the workspace is associated and the app is installed. Exits with 1 when a check fails; with `--json` it still prints the checks. |

Every command takes `--verbose`, which prints diagnostics to stderr. Setting the `DEBUG` environment variable does the same.

## How this plugin applies the conventions

The `aio commerce` plugins share one set of conventions for flags, exit codes, errors, `--json`, prompts and output: <https://github.com/adobe-commerce/aio-cli-plugin-commerce/blob/main/docs/codebase/conventions.md>. This plugin applies them as follows.

- `--json` is on every command above except `app config encryption setup` and `app config encryption doctor`, whose exit code is the result. The hidden commands don't get it either.
- Exit code 0 covers a state that already holds: `already-current`, `already-installed`, `already-unassociated`, a workspace associated with the same instance, an encryption key already set. Exit code 1 covers a state that differs from what the command needs: `not-associated`, `not-installed`, a workspace associated with another instance, `plan-blocked`, `stale-plan`.
- `app unassociate` asks for a confirmation. Without a terminal, it needs `-y`.
- `install`, `upgrade` and `unassociate` have no `--dry-run`: their `preview` shows what they would do. Every preview stores a pending plan in the app, and an upgrade preview also records on the service that an upgrade is available. `associate --dry-run` asks the service to validate the association, which changes nothing.
- The project's binding is its association with an instance. `install`, `upgrade`, `unassociate` and `doctor` act on the associated instance and never on the global default. `--instance` only checks that it is that instance; another one exits with 1. `associate` uses `--instance`, else the global default: `commerce.instance.url` and `commerce.instance.env` in aio's config, which the service needs as the instance's URL and deployment type. In CI, set them with `AIO_COMMERCE_INSTANCE_URL` and `AIO_COMMERCE_INSTANCE_ENV`.
- The workspace and its IMS org come from the project's `.aio` file, or the `AIO_PROJECT_*` variables in CI. The token comes from aio's login. In CI, put a server-to-server token in the `cli` context first, for example with the `oauth_sts` step of `adobe/aio-apps-action`.
- `install` and `upgrade` return once the run has begun, and `unassociate` follows it by default. A start that finds a run of the same operation in progress takes that run over and exits with 0.
- Every start, with or without `--follow`, leaves a background process that follows the run after the command ends, and logs to a file in the temp folder. After an uninstallation it removes the association. It doesn't start in CI, where nothing outlives the job: use `--follow` there.
- `status` reads the run without changing anything. `--follow` syncs the run, which records its outcome in the service. Runs are polled every 2 seconds, and following stops after 10 failed polls in a row. On a terminal, the run's steps are redrawn on every poll with the time of the last check; without one, a line is printed when a step changes and every 30 seconds.
- `aio config set cli.env stage`, or `AIO_CLI_ENV=stage`, calls the stage service. `AIO_COMMERCE_APP_MANAGEMENT_SERVICE_URL` overrides the service's URL.

## Exit codes and errors

| Exit code | Meaning |
| --- | --- |
| 0 | Done, or nothing to do. |
| 1 | Failed. |
| 2 | Bad usage, such as an unknown flag. |
| 3 | Not found: the extension or run does not exist. |
| 4 | Not ready: `--follow` reached `--timeout`. The run keeps going, and `--json` prints its latest state. |
| 130 | Interrupted with Ctrl-C. While following, the run id goes to stderr. |

A failed command prints its message and a hint to stderr. A command with `--json` prints `{ "error": { "code", "message", "hint"? } }` to stdout instead. The codes are:

| Code | Exit code | Meaning |
| --- | --- | --- |
| `invalid-usage` | 2 | A flag or argument is wrong or missing. |
| `not-in-project` | 1 | No folder from the working directory up has an `app.commerce.config` file. |
| `encryption-key-not-set` | 1 | `AIO_COMMERCE_CONFIG_ENCRYPTION_KEY` is in neither the environment nor the `.env` file. |
| `encryption-key-invalid` | 1 | `AIO_COMMERCE_CONFIG_ENCRYPTION_KEY` is not 64 hex characters. |
| `missing-input` | 2 | `app associate` has no instance: neither `--instance` nor a global default. |
| `confirmation-required` | 2 | `app unassociate` needs a confirmation, there is no terminal to ask in, and `-y` is missing. |
| `cancelled` | 1 | The user declined the confirmation. |
| `workspace-not-selected` | 1 | aio's config names no App Builder workspace. |
| `not-logged-in` | 1 | aio has no valid login, and can't open a browser to log in, for example in CI. |
| `invalid-instance-default` | 1 | `commerce.instance.env` in aio's config is not `paas` or `saas`. |
| `not-associated` | 1 | The workspace is not associated with a Commerce instance. |
| `instance-mismatch` | 1 | `--instance` names another instance than the associated one. |
| `association-incomplete` | 1 | The association names no Commerce instance. |
| `not-installable` | 1 | The service refused the installation, and the app is not installed: for example its last upgrade failed. When the app is installed, `install` exits with 0 and `already-installed` instead. |
| `run-not-found` | 3 | The app never ran the operation, so there is no newest run to show. |
| `run-failed` | 1 | A run failed without an error key. A failed run with an error key uses that key as the code and its message as the hint. |
| CAMS codes | 1, or 3 for a 404 | A refusal or failure of the Commerce App Management Service passes its code through, such as `stale-plan`, `plan-blocked`, `workspace-already-associated`, `commerce-access-denied` or `attempt-not-found`. |
| `cams-request-failed` | 1 | The service could not be reached, or answered without a code. |
| `unexpected-error` | 1 | Anything else, such as a file the command can't read. `--verbose` shows the details. |

## Development

oclif finds commands by file path, so each command is a file in `source/commands/commerce/app/` and the build emits one file per command in `dist/commands/`.

```sh
pnpm --filter @adobe/aio-cli-plugin-commerce-app build
./cli/aio-cli-plugin-commerce-app/bin/run.js commerce app config encryption doctor
```

The build bundles the SDK libraries the commands import, so the built plugin runs from the repository. To try it inside `aio`, run `pnpm pack` in this folder, which writes the tarball to `.local-testing/` at the repository root, then `aio plugins install file:<tarball>`. `pnpm pack` writes `oclif.manifest.json` before packing and removes it afterwards.
