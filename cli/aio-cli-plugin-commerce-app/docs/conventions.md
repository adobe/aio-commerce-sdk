# How `@adobe/aio-cli-plugin-commerce-app` applies the conventions

The `aio commerce` plugins share one set of conventions for flags, exit codes, errors, `--json`, prompts and output: <https://github.com/adobe-commerce/aio-cli-plugin-commerce/blob/main/docs/codebase/conventions.md>. This plugin applies them as follows.

- `--json` is on every command of the [Usage Guide](./usage.md) except `app init`, `app sync`, `app config encryption setup` and `app config encryption doctor`, whose exit code is the result. The hidden commands don't get it either.
- `app init` prompts only for an answer whose flag is missing. Without a terminal, a missing answer exits with 2 and `missing-input`; with `--template`, only `--name` is needed.
- `app info` collects its facts at the same time and prints nothing until it prints the report, in a box on a live terminal. It exits with 0 inside a project, whatever it can't read. A fact it can't read is `{ "error": { "code", "message" } }` in its place under `--json`.
- `app sync` changes only local files, so it has no `--dry-run`: `app doctor --local` shows what it would change. The package manager's output goes to stderr.
- Exit code 0 covers a state that already holds: `already-current`, `already-installed`, `already-unassociated`, a workspace associated with the same instance, an encryption key already set. Exit code 1 covers a state that differs from what the command needs: `not-associated`, `not-installed`, a workspace associated with another instance, `plan-blocked`, `stale-plan`.
- `app unassociate` asks for a confirmation. Without a terminal, it needs `-y`.
- `install`, `upgrade` and `unassociate` have no `--dry-run`: their `preview` shows what they would do. Every preview stores a pending plan in the app, and an upgrade preview also records on the service that an upgrade is available. `associate --dry-run` asks the service to validate the association, which changes nothing.
- The project's binding is its association with an instance. `install`, `upgrade`, `unassociate` and `doctor` act on the associated instance and never on the global default. `--instance` takes a base URL and only checks that it is that instance; another one exits with 1. `associate` uses `--instance`, else the global default: `commerce.instance.url` and `commerce.instance.env` in aio's config, which the service needs as the instance's URL and deployment type. In CI, set them with `AIO_COMMERCE_INSTANCE_URL` and `AIO_COMMERCE_INSTANCE_ENV`.
- The workspace and its IMS org come from the project's `.aio` file, or the `AIO_PROJECT_*` variables in CI. The token comes from aio's login. In CI, put a server-to-server token in the `cli` context first, for example with the `oauth_sts` step of `adobe/aio-apps-action`.
- `install` and `upgrade` return once the run has begun, and `unassociate` follows it by default. A start that finds a run of the same operation in progress takes that run over and exits with 0.
- Every start, with or without `--follow`, leaves a background process that follows the run after the command ends, and logs to a file in the temp folder. After an uninstallation it removes the association. It doesn't start in CI, where nothing outlives the job: use `--follow` there.
- `status` reads the run without changing anything. `--follow` syncs the run, which records its outcome in the service. Runs are polled every 2 seconds, and following stops after 10 failed polls in a row. When following stops on a failure, the error keeps the service's code and its hint names the `status` command that shows the run later. The `post-app-deploy` hook follows its upgrade the same way. The error of a failed run names the run's execution activation. On a terminal, the run's steps are redrawn on every poll with the time of the last check; without one, a line is printed when a step changes and every 30 seconds.
- `aio config set cli.env stage`, or `AIO_CLI_ENV=stage`, calls the stage service. `AIO_COMMERCE_APP_MANAGEMENT_SERVICE_URL` overrides the service's URL.
- Human output keeps the colors of the deprecated lib-app and lib-config binaries. Ids, versions, environment variables and config keys are cyan, and so is a `code` span such as a command, without its backticks. A run's status is yellow while it runs, green when it succeeded and red when it failed. File paths stay plain. Without colors, the backticks stay.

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
| `invalid-usage` | 2 | A flag or argument is wrong or missing, such as a `github:` template that names no `<owner>/<repo>`. |
| `not-in-project` | 1 | No folder from the working directory up has a `package.json`, or the project's `@adobe/aio-commerce-lib-app` finds no `app.commerce.config` file from the working directory up to the nearest one. |
| `lib-app-not-installed` | 1 | The working directory resolves no `@adobe/aio-commerce-lib-app`. |
| `lib-app-too-old` | 1 | The project's `@adobe/aio-commerce-lib-app` has no `./project` entry point. Update lib-app; the hint names the minimum version. |
| `invalid-app-config` | 1 | lib-app can't read or validate `app.commerce.config`. The hint lists the issues. |
| `invalid-project-file` | 1 | A file that `sync` edits is not valid YAML or JSON. In a fact of `app info`, `app.config.yaml` is invalid, and `app info` still exits with 0. |
| `invalid-extension-point-entry` | 1 | `app.config.yaml` has an entry for an extension point the app needs that is not only `$include` of its `ext.config.yaml`, such as settings declared inline or an include of another file. `sync` changes nothing. |
| `hook-conflict` | 1 | A hook in an `ext.config.yaml` runs a script file, which a command can't join. |
| `project-exists` | 1 | `app init --template` runs in a folder of an app project. Run `app init` without `--template` to finish setting it up. |
| `would-overwrite` | 1 | `app init --template` would overwrite a file in the current folder. The hint lists the files. |
| `template-not-found` | 3 | The list has no template of that name, or the repository, the ref or the folder of the template doesn't exist. |
| `template-incompatible` | 1 | The template's lock file pins an `@adobe/aio-commerce-lib-app` older than this plugin reads. The template must be updated. |
| `template-download-failed` | 1 | The template could not be downloaded from GitHub. |
| `install-failed` | 1 | The package manager failed. The hint has the command to run. |
| `bundle-failed` | 1 | esbuild can't bundle the TypeScript app config. |
| `encryption-key-not-set` | 1 | `AIO_COMMERCE_CONFIG_ENCRYPTION_KEY` is in neither the environment nor the `.env` file. |
| `encryption-key-invalid` | 1 | `AIO_COMMERCE_CONFIG_ENCRYPTION_KEY` is not 64 hex characters. |
| `missing-input` | 2 | `app associate` has no instance: neither `--instance` nor a global default. Or `app init` needs an answer, there is no terminal to ask in, and its flag is missing. |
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
| `run-failed` | 1 | A run failed without an error key. A failed run with an error key uses that key as the code and its message as the hint; without a message, the command's message names the key. |
| CAMS codes | 1, or 3 for a 404 | A refusal or failure of the Commerce App Management Service passes its code through, such as `stale-plan`, `plan-blocked`, `workspace-already-associated`, `commerce-access-denied` or `attempt-not-found`. |
| `cams-request-failed` | 1 | The service could not be reached, or answered without a code. |
| `unexpected-error` | 1 | Anything else, such as a file the command can't read. `--verbose` shows the details. |
