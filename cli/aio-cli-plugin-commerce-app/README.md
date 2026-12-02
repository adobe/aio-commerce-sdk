# @adobe/aio-cli-plugin-commerce-app

An oclif plugin for the `aio` CLI that owns the `aio commerce app` commands. It installs on its own, next to the `@adobe/aio-cli-plugin-commerce` plugin, which has the other `aio commerce` commands.

## Commands

Every command except `init` runs in an app project: the folder of the `app.commerce.config` file that the project's `@adobe/aio-commerce-lib-app`, resolved from the working directory, finds there or in a parent folder up to the nearest `package.json`. It reads that folder's `.aio` and `.env` files, so it works from any subfolder of the project. `init` sets up the nearest folder with a `package.json`, from the working directory up, else the working directory.

The commands that read the project use the project's own `@adobe/aio-commerce-lib-app`, so the files they write match the library version the app runs with. `sync`, `doctor`, `init` and the hooks need a version with the `./project` entry point, which 2.3.0 adds; the `config encryption` commands work with any version, through the `@adobe/aio-commerce-lib-config` that lib-app installed.

| Command | What it does |
| --- | --- |
| `aio commerce app init [--name <name>] [--format <ts\|esm\|cjs>] [--domain <feature>...]` | Sets up an app in the current project, or a new one: creates `package.json` when there is none, installs `@adobe/aio-commerce-sdk` and `@adobe/aio-commerce-lib-app`, and, without an `app.commerce.config` file, asks for the app's name, the file's format and its features (`--domain`, repeatable) and writes the file. Then it sets the package's name, description and version from the config, writes the two hook variables below to `.env` when they are missing, and runs `sync`. Without a terminal, every answer needs its flag. |
| `aio commerce app init --template <template> [--name <name>]` | Starts the app from an App Management starter kit, sample or reference app instead: downloads its folder from GitHub into the current folder, installs the template's dependencies at the versions it declares, sets `metadata.displayName` and `metadata.id` in its `app.commerce.config` to the name, then finishes as `init` does. It writes nothing when the current folder is in an app project, when a file of the template exists, or when the lock file of the package manager that installs it (npm, pnpm, yarn or bun, detected as for any project) pins an `@adobe/aio-commerce-lib-app` older than 2.3.0, the first with the `./project` entry point. Without such a lock file, the install decides, and an older lib-app ends with `lib-app-too-old`. Without `--template` and `--format` or `--domain`, `init` on a terminal asks whether to start from scratch, from a starter kit, from a sample or from a reference app. The list of templates is `templates.json` in this package, which the plugin reads from the SDK repository's default branch, else uses the copy it ships with. `<template>` is a name of that list, such as `payment-method`, or `github:<owner>/<repo>/<path>` for a folder of any GitHub repository, such as a fork. Either one takes `#<ref>` for a branch, tag or commit instead of the default branch, such as `payment-method#beta`. |
| `aio commerce app sync [--extension <id>]` | Updates the project's files to what `app.commerce.config` needs: the generated files, the `ext.config.yaml` of each extension point, `app.config.yaml`, `install.yaml` and `package.json`, keeping what you added to them. It formats with prettier only the files it creates. It installs the packages it declared with the project's package manager, bundles a TypeScript app config, creates the encryption key when a config field is a password and the key is missing, and makes App Builder's webpack build compile TypeScript actions. It is safe to run at any time. `--extension` updates one extension point's `ext.config.yaml`, as the `pre-app-build` hook does. `generate` is a hidden alias. |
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
| `aio commerce app unassociate status [RUN-ID] [--follow] [--timeout <duration>] [--instance <base-url>] [--json]` | Shows `RUN-ID`, else the newest uninstallation run. Once the association is removed, it reports `{ "kind": "already-unassociated" }`. |
| `aio commerce app doctor [--local] [--instance <base-url>] [--json]` | Checks the project's files first: that `sync` would change none of them (`drift`, comparing JSON and YAML by value), that the runtime actions `app.commerce.config` references are declared, exist and are web actions where needed (`action-references`), that the encryption key is valid when a config field is a password (`encryption-key`), and that webpack compiles TypeScript actions (`webpack`). Then it checks that a workspace is selected, aio is logged in, the workspace is associated and the app is installed. `--local` runs only the checks of the files. Each check says whether `aio commerce app sync` fixes it, as a linter's fixable findings: drift, a missing webpack config and a missing encryption key are fixable; the other checks are not. The human output says once, at the end, which checks sync fixes. Exits with 1 when a check fails; with `--json` it still prints the checks. The `--json` document is `{ "checks": [...] }`, each check with its `name`, `scope` (`local` or `live`), `status` (`pass`, `warn`, `fail` or `skip`), `message`, `remediation` when it says what to do, and `fixable`, true only on a check that didn't pass and that sync fixes. |
| `aio commerce app info [--json]` | Shows what someone who helps with a problem needs, from the fields it names and nothing else: the versions of the `aio commerce` plugins, Node and the project's `@adobe/aio-commerce-*` packages, the package manager; the OS, the aio version and aio's plugins; the project's root and `app.commerce.config` file, with its format, its domains and how many items each list has, without any value; the App Builder org, project and workspace ids; the extension points and their package and action names, and whether each action is a web action, as `aio app info` reads them; the association, the app's status and its latest runs; and a summary of `doctor`. |

`sync` never edits the project's webpack config. It creates `webpack-config.cjs` when the project has none (App Builder reads only a CommonJS one). When the project's config, which the plugin requires, exports no object or array of objects with a rule that compiles TypeScript files, or throws while it loads, `sync` prints the rule to add and `doctor` warns about it. App Builder also calls a config that exports a function; the plugin doesn't, so it warns about such a config too.

Every command takes `--verbose`, which prints diagnostics to stderr. Setting the `DEBUG` environment variable does the same.

## App Builder hooks

`sync` writes these hooks to the `ext.config.yaml` of each extension point, next to any command the hook already runs. They are hidden commands that only App Builder runs. Each takes `--extension <id>`, else the `EXTENSION` environment variable, else it works on every extension point.

| Hook | What it does |
| --- | --- |
| `aio commerce app hooks pre-app-build` | Runs `sync` for the extension point, then the checks of `doctor --local` that `sync` can't fix, and exits with 1 when one fails. For `commerce/extensibility/1` it copies the workspace's OAuth Server-to-Server credential to the deprecated `AIO_COMMERCE_AUTH_IMS_*` variables in `.env`. When the Admin UI has a view, it sets `NODE_ENV=production` in `.env`. |
| `aio commerce app hooks pre-app-dev`, `pre-app-run` | Set `NODE_ENV=development` in `.env`. |
| `aio commerce app hooks post-app-deploy` | Plans an upgrade of the installed app to the deployed version. With `metadata.upgradeMode` set to `auto`, it starts the upgrade and follows it until it ends, and exits with 1 when it fails; with `manual`, the plan waits for `aio commerce app upgrade`. It does nothing when the app is not associated or installed, or is already up to date. On stage, `AIO_COMMERCE_APP_SKIP_POST_DEPLOY_HOOK` skips it. |

The hooks need an `aio` CLI whose `@adobe/aio-cli-plugin-app` reloads the app config after a `pre-app-build` hook and fails the build when that hook fails (adobe/aio-cli-plugin-app#947, #948 and #949). Two variables turn that on, and `init` writes both to `.env`:

```sh
AIO_RELOAD_CONFIG_ON_PRE_HOOKS=pre-app-build
AIO_FAIL_ON_HOOK_ERROR=pre-app-build
```

Every machine that runs `aio app build`, `aio app run` or `aio app deploy` needs this plugin, CI included. With `adobe/aio-apps-action`, install it before the build, next to the `oauth_sts` step, and set the variables when `.env` is not in the repository:

```yaml
- name: Install the aio commerce plugin
  run: aio plugins install @adobe/aio-cli-plugin-commerce
- name: Authenticate
  uses: adobe/aio-apps-action@4.1.0
  with:
    command: oauth_sts
    # ...
- name: Build and deploy
  uses: adobe/aio-apps-action@4.1.0
  env:
    AIO_RELOAD_CONFIG_ON_PRE_HOOKS: pre-app-build
    AIO_FAIL_ON_HOOK_ERROR: pre-app-build
  with:
    command: deploy
    # ...
```

The action records the `oauth_sts` token as expiring 30 minutes after it is generated, so run that step right before the deploy.

## How this plugin applies the conventions

The `aio commerce` plugins share one set of conventions for flags, exit codes, errors, `--json`, prompts and output: <https://github.com/adobe-commerce/aio-cli-plugin-commerce/blob/main/docs/codebase/conventions.md>. This plugin applies them as follows.

- `--json` is on every command above except `app init`, `app sync`, `app config encryption setup` and `app config encryption doctor`, whose exit code is the result. The hidden commands don't get it either.
- `app init` prompts only for an answer whose flag is missing. Without a terminal, a missing answer exits with 2 and `missing-input`; with `--template`, only `--name` is needed.
- `app info` collects its facts at the same time and prints nothing until it prints the report, in a box on a live terminal. It exits with 0 inside a project, whatever it can't read. A fact it can't read is `{ "error": { "code", "message" } }` in its place under `--json`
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

## Development

oclif finds commands by file path, so the build emits one file per command in `dist/commands/`, from the command's folder in `source/commands/`, as the `entry` map in `tsdown.config.ts` lists.

```sh
pnpm --filter @adobe/aio-cli-plugin-commerce-app build
./cli/aio-cli-plugin-commerce-app/bin/run.js commerce app config encryption doctor
```

The build bundles the SDK libraries the commands import, so the built plugin runs from the repository. To try it inside `aio`, run `pnpm pack` in this folder, which writes the tarball to `.local-testing/` at the repository root, then `aio plugins install file:<tarball>`. `pnpm pack` writes `oclif.manifest.json` before packing and removes it afterwards.
