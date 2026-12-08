# `@adobe/aio-cli-plugin-commerce-app` Documentation

## Overview

This plugin adds the `aio commerce app` commands to the `aio` CLI. They create, develop and operate an App Management app from its project folder: they set up the project, keep its files in line with `app.commerce.config`, check it, and associate, install, upgrade and uninstall the app on a Commerce instance. The exit codes, the error codes and the rules every command follows are in [How this plugin applies the conventions](./conventions.md).

## Commands

Every command except `init` runs in an app project: the folder of the `app.commerce.config` file that the project's `@adobe/aio-commerce-lib-app`, resolved from the working directory, finds there or in a parent folder up to the nearest `package.json`. It reads that folder's `.aio` and `.env` files, so it works from any subfolder of the project. `init` sets up the folder its path argument names, else the working directory, and never a parent folder.

The commands that read the project use the project's own `@adobe/aio-commerce-lib-app`, so the files they write match the library version the app runs with. `sync`, `doctor`, `init` and the hooks need 2.4.0 or later; the `config encryption` commands work with any version, through the `@adobe/aio-commerce-lib-config` that lib-app installed.

| Command | What it does |
| --- | --- |
| `aio commerce app init [PATH] [--name <name>] [--format <ts\|esm\|cjs>] [--domain <domain>...] [-y]` | Sets up an app in the folder `PATH` names, else the current folder, which a terminal asks for when `PATH` is missing. It shows the folder before it writes anything and creates it when it doesn't exist. A folder that isn't empty needs a second confirmation, which `-y` gives, and without a terminal it needs `-y`. Then it creates `package.json` when there is none, installs `@adobe/aio-commerce-sdk` and `@adobe/aio-commerce-lib-app`, and, without an `app.commerce.config` file, asks for the app's name, the file's format and its domains (`--domain`, repeatable) and writes the file. Then it sets the package's name, description and version from the config, writes the two hook variables below to `.env` when they are missing and names them, and runs `sync`. It ends with the checks of `doctor --local` that don't pass, such as runtime actions the new config references but the project doesn't have yet, and the commands that deploy, associate and install the app. Without a terminal, every answer needs its flag. The name gives the app's id, so it takes letters, numbers, spaces and hyphens. |
| `aio commerce app init [PATH] --template <template> [--name <name>] [-y]` | Starts the app from an App Management starter kit, sample or reference app instead: downloads its folder from GitHub into the folder, installs the template's dependencies at the versions it declares, sets `metadata.displayName` and `metadata.id` in its `app.commerce.config` to the name, then finishes as `init` does. It writes nothing when the folder is in an app project, when a file of the template exists, or when the lock file of the package manager that installs it (npm, pnpm, yarn or bun, detected as for any project) pins an `@adobe/aio-commerce-lib-app` older than 2.4.0. Without such a lock file, the install decides, and an older lib-app ends with `lib-app-too-old`. Without `--template` and `--format` or `--domain`, `init` on a terminal asks whether to start from scratch, from a starter kit, from a sample or from a reference app. The plugin reads the list of templates from the SDK repository's default branch, else uses the copy it ships with. `<template>` is a name of that list, such as `payment-method`, and `init --help` lists the names the plugin ships with, or `github:<owner>/<repo>/<path>` for a folder of any GitHub repository, such as a fork. Either one takes `#<ref>` for a branch, tag or commit instead of the default branch, such as `payment-method#beta`. |
| `aio commerce app sync [--extension <id>]` | Updates the project's files to what `app.commerce.config` needs: the generated files, the `ext.config.yaml` of each extension point, `app.config.yaml`, `install.yaml` and `package.json`, keeping what you added to them. It formats with prettier only the files it creates. It installs the packages it declared with the project's package manager, bundles a TypeScript app config, creates the encryption key when a config field is a password and the key is missing, and makes App Builder's webpack build compile TypeScript actions. When the workspace is associated with a Commerce instance and `.aio` records none or another one, it records the associated instance in `.aio`, and when the workspace has no association, it clears the instance `.aio` records. The `pre-app-build` hook skips this step. It is safe to run at any time. `--extension` updates one extension point's `ext.config.yaml`, as the `pre-app-build` hook does. `generate` is a hidden alias. |
| `aio commerce app config encryption setup [--dry-run]` | Writes a new `AIO_COMMERCE_CONFIG_ENCRYPTION_KEY` to the `.env` file at the project root. Exits with 0 and changes nothing when a valid key is already set, in that file or in the environment, and with 1 when that key is invalid. The key decrypts the password fields saved with it, so every place that deploys the app needs the same value. |
| `aio commerce app config encryption doctor` | Checks that `AIO_COMMERCE_CONFIG_ENCRYPTION_KEY`, from the environment or else from that `.env` file, is 64 hex characters. |
| `aio commerce app associate [--instance <instance>] [--dry-run] [--json]` | Associates the project's App Builder workspace with a Commerce instance: `--instance`, which takes a base URL, a tenant id or an alias, else the instance the app project is associated with, else the default that `aio commerce instance use` selects for the org selected in aio. Then it binds that instance in the project's `.aio`, so the `aio commerce` commands use it in the project. Exits with 0 when the workspace is already associated with that instance. |
| `aio commerce app install [--plan <id>] [--follow] [--timeout <duration>] [-y] [--instance <instance>] [--json]` | Makes a new installation plan, prints it, asks, then starts that plan, or installs without a plan when the app has none. Without a terminal it needs `-y`, or `--plan` with a plan that `install preview` printed, which it starts without asking. |
| `aio commerce app install preview [--instance <instance>] [--json]` | Asks the app for an installation plan without starting it, and prints the command that starts it. The plan replaces the app's pending plan. |
| `aio commerce app install status [RUN-ID] [--follow] [--timeout <duration>] [--instance <instance>] [--json]` | Syncs `RUN-ID`, else the newest installation run, once and shows it. |
| `aio commerce app upgrade [--plan <id>] [--follow] [--timeout <duration>] [-y] [--instance <instance>] [--json]` | Makes a new upgrade plan, prints it, asks, then starts that plan. Without a terminal it needs `-y`, or `--plan` with a plan that `upgrade preview` printed, which it starts without asking. |
| `aio commerce app upgrade preview [--instance <instance>] [--json]` | Asks the app for an upgrade plan to the deployed version without starting it, and prints the command that starts it. The plan replaces the app's pending plan, and the service records that an upgrade is available. |
| `aio commerce app upgrade status [RUN-ID] [--follow] [--timeout <duration>] [--instance <instance>] [--json]` | Syncs `RUN-ID`, else the latest upgrade run, once and shows it. |
| `aio commerce app unassociate [--plan <id>] [--no-follow] [--timeout <duration>] [-y] [--instance <instance>] [--json]` | Makes a new uninstallation plan, prints it and asks before it starts that plan, or uninstalls without a plan when the app needs none. Then it follows the run, removes the association and clears the instance from the project's `.aio`. `--plan` starts a plan that `unassociate preview` printed, without asking. Running it again finishes an unassociation that stopped halfway. |
| `aio commerce app unassociate preview [--instance <instance>] [--json]` | Asks the app for an uninstallation plan without starting it, and prints the command that starts it. The plan replaces the app's pending plan. |
| `aio commerce app unassociate status [RUN-ID] [--follow] [--timeout <duration>] [--instance <instance>] [--json]` | Syncs `RUN-ID`, else the newest uninstallation run, once and shows it. Once the association is removed, it reports the workspace as unassociated, without a run. |
| `aio commerce app doctor [--local] [--instance <instance>] [--json]` | Checks the project's files first: that `sync` would change none of them (`drift`, comparing JSON and YAML by value), that the runtime actions `app.commerce.config` references are declared, exist and are web actions where needed (`action-references`), that the encryption key is valid when a config field is a password (`encryption-key`), and that webpack compiles TypeScript actions (`webpack`). Then it checks that a workspace is selected, aio is logged in, the workspace is associated, the project's `.aio` records the associated instance, and no instance without an association (`aio-instance`) and the app is installed. `--local` runs only the checks of the files. A check that `aio commerce app sync` fixes says so, as a linter's fixable findings: drift, a missing webpack config, a missing encryption key and `aio-instance` are fixable; the other checks are not. The checks print under two headings, the project's files and the workspace and installation, and the last line counts each status and the checks sync fixes. It never opens a browser to log in, and runs without the project's dependencies installed. Exits with 1 when a check fails; with `--json` it still prints the checks, each with its `name`, `label`, `group` and `status`, `fix` with the sync command when sync fixes it, `durationMs` for the checks that call a service, and for `drift` the `files` sync would change. |
| `aio commerce app info [--json]` | Shows what someone who helps with a problem needs, from the fields it names and nothing else: the versions of the `aio commerce` plugins, Node and the project's `@adobe/aio-commerce-*` packages, the package manager; the OS, the aio version and aio's plugins; the app's id, name and version; the project's root and `app.commerce.config` file, with its format, its domains and how many items each list has, without any value; the App Builder org, project and workspace ids; the extension points and their package and action names, and whether each action is a web action, as `aio app info` reads them; the association, the app's status and its latest runs; and a summary of `doctor`. Like `doctor`, it never opens a browser to log in, and runs without the project's dependencies installed. |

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

```bash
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
