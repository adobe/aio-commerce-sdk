# `@adobe/aio-cli-plugin-commerce-app` Documentation

## Overview

This plugin adds the `aio commerce app` commands to the `aio` CLI. They create, develop and operate an App Management app from its project folder: they set up the project, keep its files in line with `app.commerce.config`, check it, and associate, install, upgrade and uninstall the app on a Commerce instance. Each command's `--help` lists its flags and examples. The rules every command follows, such as exit codes, `--json` and prompts, are in [How this plugin applies the conventions](./conventions.md).

## The app project

Every command except `init` and the ones in [Associate and install](#associate-and-install) runs in an app project: the folder of the `app.commerce.config` file that the project's `@adobe/aio-commerce-lib-app` finds from the working directory up. The commands read that folder's `.aio` and `.env` files, so they work from any subfolder of the project.

The commands that read or write the project use the project's own `@adobe/aio-commerce-lib-app`, so the files they write match the library version the app runs with. When the project's lib-app is too old for them, they say so and point to `migrate`, which installs the version they need. The `config encryption` commands work with any version.

## Set up and maintain a project

- `aio commerce app init` sets up an app in a folder, the current one by default. It installs the SDK and lib-app, asks for the app's name, the format of its config file and its domains when the folder has no `app.commerce.config` yet, writes that file and runs `sync`. It ends with the checks that still fail, such as runtime actions the new config references but the project doesn't have yet, and the commands that deploy, associate and install the app. On a terminal it asks for what its flags don't give, and it asks again before it writes into a folder that isn't empty or is inside another app project.
- `aio commerce app init --template <template>` starts from an App Management starter kit, sample or reference app instead. It downloads the template from GitHub, installs its dependencies at the versions it declares, names the app and finishes as `init` does. It writes nothing when the folder is already in an app project, when a file of the template would be overwritten, or when the template pins a lib-app this plugin can't read. `init --help` lists the templates the plugin ships with; the plugin reads the current list from the SDK repository. A template can also come from any GitHub folder, such as a fork, and from a branch, tag or commit, given after `#` or with `--ref`.
- `aio commerce app init --ref <branch|tag|commit>` takes the template that `--template` names, or the one picked on the terminal, from that branch, tag or commit of its repository. With `--ref`, the terminal offers only templates, and without a terminal `--template` is required. A ref after `#` that differs from `--ref` is refused.
- `aio commerce app init --package-manager <npm|pnpm|yarn|bun>` (or `--pm`) installs with that package manager instead of the folder's. It fails with `package-manager-missing` when that package manager isn't installed, and with `unsupported-package-manager` for Yarn 2 or later, which it doesn't support yet. With a template whose lock file belongs to another package manager, it leaves that lock file out, removes a `packageManager` field of `package.json` that names another package manager, and installs from `package.json`. In a folder that already uses another package manager, through its lock file or the `packageManager` field, it warns and keeps that one.
- `aio commerce app sync` updates the project's files to what `app.commerce.config` needs: the generated files, the extension points' `ext.config.yaml`, `app.config.yaml`, `install.yaml`, `package.json` and the `.env` variables the hooks need, keeping what you added to them. It installs the packages it declared, makes App Builder's webpack build compile TypeScript actions, and creates the encryption key when a config field is a password. It also records the associated instance in `.aio`. It is safe to run at any time, and `--dry-run` shows what it would change.
- `aio commerce app migrate` moves a project set up with the old `aio-commerce-lib-app` binary to this plugin, and upgrades the project's lib-app to the version the plugin needs. It runs each migration whose old state it finds and names it, so it is safe to run again. Run `sync` after it.
- `aio commerce app doctor` checks the project: its files first, then, unless `--local` is given, the workspace, the login, the association and the installation, and whether aio is up to date. A check that `sync` or `migrate` fixes says so, and the summary names the command that fixes them. It never opens a browser to log in, and runs without the project's dependencies installed.
- `aio commerce app info` shows what someone who helps with a problem needs: the versions of the plugins, Node, aio and the project's Commerce packages, the project and its config without any value, the App Builder workspace and extension points, the association with its latest runs, and a summary of `doctor`.

`sync` never edits an existing webpack config. It creates one when the project has none. When the project's config has no rule that compiles TypeScript files, or the plugin can't read it, `sync` prints the rule to add and `doctor` warns about it.

## Encryption key

Password fields of the app's config are saved encrypted with a key in the project's `.env`. `aio commerce app config encryption setup` writes a new key when none is set, and `aio commerce app config encryption doctor` checks the key that is set. When no config field is a password, no key is needed, and both doctor commands pass without one. The key decrypts the passwords saved with it, so every place that deploys the app needs the same value.

## Business configuration

The app's business configuration is the values of the fields `businessConfig.schema` declares in `app.commerce.config`, saved at a scope of the app's scope tree. A scope inherits each value it has none of its own for from its parent scope, and the global scope from the field's default. The `config` commands read and change the values in the app deployed in the project's App Builder workspace, through the actions lib-app generates for it, so the app must be deployed.

- `aio commerce app config schema` shows the fields with their labels, types, defaults, options and descriptions. `--local` reads them from `app.commerce.config` instead, where a dynamic list has no options yet.
- `aio commerce app config list` shows the values at a scope, each with where it comes from. `aio commerce app config get <KEY>` prints one value alone, for scripts.
- `aio commerce app config set <KEY> <VALUE>` saves a value at a scope. A boolean takes `true` or `false`, a list one of its options' values, a multiple list one VALUE per option, and a `url`, `email` or `tel` field a URL, an email address or a phone number. `-` as VALUE reads one value from stdin, which keeps a secret out of the shell history. Without VALUE, a terminal asks for it, masked for a password.
- `aio commerce app config unset <KEY>` removes the scope's own value, so that the scope inherits it again. It asks first.
- `aio commerce app config open` opens the app's configuration page in the App Management UI, at the scope `--scope` names, else at the page's default.
- `aio commerce app config scopes list` shows the app's scope tree. `aio commerce app config scopes sync` saves the instance's websites, stores and store views as the app's Commerce scopes, under the `commerce` scope, and `aio commerce app config scopes unsync` removes them. Run sync again after the instance's websites or store views change.

`--scope` takes a scope's id, its code, or `<level>:<code>` when several scopes share the code, and is `global` by default. A scope shows as its code when its level is the same, such as `global`, and as `<level>:<code>` otherwise. The fields depend on the instance's type, saas or paas, so the commands need an instance: `--instance`, else the one the app project is associated with, else the saved default. Password values never print: the app returns them masked.

## Associate and install

The app's App Builder workspace is associated with a Commerce instance, and the app is then installed on it. These commands call the Commerce App Management Service.

- `aio commerce app associate` associates the workspace with an instance: the one `--instance` names, else the one the app project or the instance plugin selects. It records the instance in the project's `.aio`, so the `aio commerce` commands use it in the project.
- `aio commerce app install`, `upgrade` and `unassociate` make a plan, show it and ask before they start it. `upgrade` moves the installed app to the deployed version. `unassociate` uninstalls the app, then removes the association and clears the instance from `.aio`; running it again finishes an unassociation that stopped halfway.
- Each of them has `preview`, which makes the plan without starting it and prints its changes, or only its id when stdout is not a terminal, and the command that starts it with `--plan`, and `status`, which shows the newest run, or a given one, and follows it with `--follow`.

A start leaves a background process that follows the run after the command ends, so the app's state is recorded even when you don't wait. In CI, use `--follow` instead.

These commands also run outside an app project, for an app deployed from elsewhere. There they act on the app that `--extension <id>` names on the instance `--instance` or the saved default selects, else on the app of the workspace `--workspace <id>` names, else on the app of the workspace `aio console workspace select` selects. `associate` takes the workspace from `--project <id>` and `--workspace <id>` together, else from that console selection. Outside a project nothing reads or writes `.aio`, and the commands they print name the workspace with `--workspace`. Without a terminal, none of them acts on the console selection: pass `--workspace` or `--extension`, and to `associate` `--project` and `--workspace`.

`aio commerce instance apps [INSTANCE]` lists every app associated with an instance, sorted by name, with its status, version, Developer Console project and workspace, and the domains its app config uses: Eventing, Webhooks, Admin UI and Business configuration. `--ids` adds the extension id and the workspace id. On a terminal that shows links, the project and the workspace link to their Console pages, except on aio's stage environment. `--json` has all of it, ids included, with the domains as `eventing`, `webhooks`, `admin-ui` and `business-config`. The instance is the argument, else the one the instance plugin selects for the folder. `--status` keeps the apps with the given statuses: `associated`, `installed`, `partially-installed`, `uninstalled` or `unassociated`, such as `installed,partially-installed`. The plugin adds this command to the instance plugin's `aio commerce instance` topic, since it lists what the Commerce App Management Service knows about the instance.

Three commands open the App Management UI in Experience Cloud, in the instance's IMS organization. Each opens the browser only on a terminal and always prints the URL on stdout.

- `aio commerce instance apps open [INSTANCE]` (alias `aio commerce instance apps manage`) opens the UI for an instance: the argument, else the one the instance plugin selects for the folder.
- `aio commerce instance apps configure <EXTENSION_ID> [INSTANCE]` opens the configuration page of the app with that extension id on the instance, chosen the same way.
- `aio commerce app config open [--scope <scope>]` opens the configuration page of the app project's app, on the instance its workspace is associated with, at the scope `--scope` names.

## App Builder hooks

`sync` adds the plugin's hooks to the `ext.config.yaml` of each extension point, next to any command the hook already runs. They are hidden commands that only App Builder runs, for one extension point or for all of them.

- `pre-app-build` runs `sync` for the extension point, then the checks of `doctor --local` that `sync` can't fix, and fails the build when one fails. It also prepares the `.env` values the build needs, and warns about actions that still read deprecated inputs. When it passes, it prints one line on stderr with how many files `sync` changed and how many checks passed.
- `pre-app-dev` and `pre-app-run` prepare `.env` for a local run.
- `post-app-deploy` plans an upgrade of the installed app to the deployed version. When the app's config sets automatic upgrades, it starts the upgrade and follows it; when the run takes too long, it leaves it to a background process and names the command that keeps following. Otherwise it prints the commands that review and start the upgrade. When the app is not associated or not installed, it names the command that does it and the App Management UI.

The hooks need a recent `@adobe/aio-cli-plugin-app`, which reloads the app config and the environment after the `pre-app-build` and `pre-app-run` hooks and fails the build when `pre-app-build` fails; `doctor` checks its version. Three variables turn that on, each a comma-separated list of hooks. `init` and `sync` add each variable the project's `.env` doesn't set, and the hooks missing from one it sets. `pre-app-dev` takes effect once aio reloads after that hook.

```bash
AIO_FAIL_ON_HOOK_ERROR=pre-app-build
AIO_RELOAD_CONFIG_ON_PRE_HOOKS=pre-app-build,pre-app-run,pre-app-dev
AIO_RELOAD_ENV_ON_PRE_HOOKS=pre-app-build,pre-app-run,pre-app-dev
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
    AIO_FAIL_ON_HOOK_ERROR: pre-app-build
    AIO_RELOAD_CONFIG_ON_PRE_HOOKS: pre-app-build,pre-app-run,pre-app-dev
    AIO_RELOAD_ENV_ON_PRE_HOOKS: pre-app-build,pre-app-run,pre-app-dev
  with:
    command: deploy
    # ...
```

The action records the `oauth_sts` token as expiring 30 minutes after it is generated, so run that step right before the deploy.
