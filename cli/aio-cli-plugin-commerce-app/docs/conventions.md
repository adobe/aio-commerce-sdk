# How `@adobe/aio-cli-plugin-commerce-app` applies the conventions

The `aio commerce` plugins share one set of conventions for flags, exit codes, errors, `--json`, prompts and output: <https://github.com/adobe-commerce/aio-cli-plugin-commerce/blob/aio-commerce-cli/core/CONVENTIONS.md>. This plugin applies them as follows.

- `--json` is on every command of the [Usage Guide](./usage.md) except `app init`, `app sync`, `app config encryption setup` and `app config encryption doctor`, whose exit code is the result. The hidden commands don't get it either.
- `app init` sets up the folder its path argument names, else the current folder; it never walks up to a parent project. On a terminal without the argument it asks which folder, offering the current one. It shows the folder before it writes anything. When the folder isn't empty, it asks once more before it writes anything, with No as the default, whether the folder came from the argument or the question. `-y` skips that question, and without a terminal a folder that isn't empty needs `-y`, otherwise it exits with 2 and `confirmation-required`.
- `app init` prompts only for an answer whose flag is missing. Without a terminal, a missing answer exits with 2 and `missing-input`; with `--template`, only `--name` is needed. It checks the answers before it writes or installs anything, and reports every missing answer and an invalid name in one error. The features of `--domain` come from the project's lib-app, so when lib-app isn't installed yet, `init` checks them after it installs lib-app and before it writes the app config. In a folder with a `package.json` but without lib-app, only lib-app can tell whether the folder already has an app config, so the missing answers are checked at that point too. On a terminal it asks for the name and the format before it installs anything, and for the features once lib-app is installed, since the features come from it.
- `app info` collects its facts at the same time, under a spinner on a terminal, and prints them as rows. It exits with 0 inside a project, whatever it can't read. A fact it can't read is `{ "error": { "code", "message" } }` in its place under `--json`.
- `app doctor` and `app info` never start aio's browser login. Logged out, the login check fails with `aio login` as its next command, and the checks of the project's files still run. They also run in a project whose dependencies are not installed: the `lib-app` check fails with the project's install command, and the facts that need lib-app are unreadable.
- `app sync` changes only local files, so it has no `--dry-run`: `app doctor --local` shows what it would change. The package manager's output goes to stderr.
- Exit code 0 covers a state that already holds: `already-current`, `already-installed`, `already-unassociated`, a workspace associated with the same instance, a valid encryption key already set. Exit code 1 covers a state that differs from what the command needs: `not-associated`, `not-installed`, a workspace associated with another instance, `plan-blocked`, `stale-plan`.
- `install`, `upgrade` and `unassociate` have no `--dry-run`: their `preview` shows what they would do and prints the command that starts that plan with `--plan`. Every preview stores the app's pending plan in place of any earlier one, so a plan id from an earlier preview gets `stale-plan`, and an upgrade preview also records on the service that an upgrade is available. `associate --dry-run` asks the service to validate the association, which changes nothing.
- Without `--plan`, `install`, `upgrade` and `unassociate` make a new plan and print it. A plan with a blocking issue stops with `plan-blocked` before anything starts. On a terminal they ask before they start that plan, and `-y` skips the question. A plan can also clean up what drifted from the app's config, so without a terminal they need `-y` or `--plan`, and refuse before they make a plan. `--plan` is the approval of a reviewed plan, so it never asks.
- Instances are selected as [section 6 of the conventions](https://github.com/adobe-commerce/aio-cli-plugin-commerce/blob/aio-commerce-cli/core/CONVENTIONS.md#6-instance-selection) says, through the instance plugin's `commerce:instance:resolve` hook, so `--instance` takes a base URL, a tenant id or an alias, and the errors of the hook keep the instance plugin's codes. The project's binding is its association with an instance: `install`, `upgrade`, `unassociate` and `doctor` act on the associated instance, and `--instance` only checks it. `associate` uses `--instance`, else the instance the hook resolves for the app project, when it belongs to the org selected in aio. In CI, pass `--instance`.
- Only `associate` and `unassociate` write the instance into the project's `.aio`, through the instance plugin's `commerce:instance:bind` hook. `associate` binds it once the service has the association, also when the association was already there, and refuses to replace a `.aio` that aio can't parse. `unassociate` clears it once the association is removed or when there is none, and the background process does so when it removes the association.
- The workspace and its IMS org come from the project's `.aio` file, or the `AIO_PROJECT_*` variables in CI. The token comes from aio's login, as section 6 says.
- `install` and `upgrade` return once the run has begun, and `unassociate` follows it by default. A start that finds a run of the same operation in progress says so, takes that run over as `adopted` and exits with 0.
- Every start, with or without `--follow`, leaves a background process that follows the run after the command ends, and logs to a file in the temp folder. After an uninstallation it removes the association. It doesn't start in CI, where nothing outlives the job, so a start without `--follow` warns that nothing records how the run ends: use `--follow` there. The background process keeps retrying a failed sync for about 5 minutes, where `--follow` gives up after about 30 seconds.
- `status` syncs the run once, which records its progress in the service, and prints it without waiting. It exits with 0 whatever the run's state, a failed run included. With `--follow` it syncs the run until it ends and exits as the start would. Runs are polled every 2 seconds. A failed poll that the service marks as retryable is retried as section 4 of the conventions says; any other failure stops following, and the error keeps the service's code. The `post-app-deploy` hook follows its upgrade the same way. A run that fails while a command follows it is `run-failed`, with the failed step, the app's message and the command that reads the app's logs. A refusal prints the plugin's own message; the service's message stays in `details.service`.
- The plugin declares the `commerce` topic with the description the facade gives it, so `aio commerce --help` reads the same when this plugin is installed alone. Change both together.
- `aio config set cli.env stage`, or `AIO_CLI_ENV=stage`, calls the stage service. `AIO_COMMERCE_APP_MANAGEMENT_SERVICE_URL` overrides the service's URL.

## Exit codes and errors

The exit codes are those of the conventions. Exit code 3 means the extension or run does not exist. Following a run, its `--timeout` and Ctrl-C work as [section 4 of the conventions](https://github.com/adobe-commerce/aio-cli-plugin-commerce/blob/aio-commerce-cli/core/CONVENTIONS.md#4-long-running-operations) says. `unassociate` follows by default.

Errors print as [section 2 of the conventions](https://github.com/adobe-commerce/aio-cli-plugin-commerce/blob/aio-commerce-cli/core/CONVENTIONS.md#2-exit-codes-and-errors) says, and its codes keep their meaning here. These are the plugin's own codes, and the shared ones whose use is specific to this plugin:

| Code | Exit code | Meaning |
| --- | --- | --- |
| `invalid-usage` | 2 | Besides a wrong or missing flag or argument: a `github:` template of `app init` that names no `<owner>/<repo>`. |
| `not-in-project` | 1 | No folder from the working directory up has a `package.json`, or the project's `@adobe/aio-commerce-lib-app` finds no `app.commerce.config` file from the working directory up to the nearest one. |
| `lib-app-not-installed` | 1 | The working directory resolves no `@adobe/aio-commerce-lib-app`. When `package.json` declares it, the error's next command is the project's install command. |
| `lib-app-too-old` | 1 | The project's `@adobe/aio-commerce-lib-app` has no `./project` entry point. Update lib-app; the hint names the minimum version. |
| `invalid-app-config` | 1 | lib-app can't read or validate `app.commerce.config`. The hint lists the issues. |
| `invalid-project-file` | 1 | A file that `sync` edits is not valid YAML or JSON, `app.config.yaml` or a file it includes can't be read, or the `.env` file can't be read. In a fact of `app info`, `app.config.yaml` is invalid, and `app info` still exits with 0. |
| `invalid-extension-point-entry` | 1 | `app.config.yaml` has an entry for an extension point the app needs that is not only `$include` of its `ext.config.yaml`, such as settings declared inline or an include of another file. `sync` changes nothing. |
| `hook-conflict` | 1 | A hook in an `ext.config.yaml` runs a script file, which a command can't join. |
| `project-exists` | 1 | `app init --template` runs in a folder of an app project. Run `app init` without `--template` to finish setting it up. |
| `would-overwrite` | 1 | `app init --template` would overwrite a file in the folder it sets up. The hint lists the files. |
| `template-not-found` | 3 | The list has no template of that name, or the repository, the ref or the folder of the template doesn't exist. |
| `template-incompatible` | 1 | The template's lock file pins an `@adobe/aio-commerce-lib-app` older than this plugin reads. The template must be updated. |
| `template-download-failed` | 1 | The template could not be downloaded from GitHub. |
| `install-failed` | 1 | The package manager failed. The hint has the command to run. |
| `unsupported-package-manager` | 1 | The project's lock file or `packageManager` field names a package manager other than npm, pnpm, yarn or bun. In a fact of `app info`, `app info` still exits with 0. |
| `bundle-failed` | 1 | esbuild can't bundle the TypeScript app config. |
| `encryption-key-not-set` | 1 | `AIO_COMMERCE_CONFIG_ENCRYPTION_KEY` is in neither the environment nor the `.env` file. |
| `encryption-key-invalid` | 1 | `AIO_COMMERCE_CONFIG_ENCRYPTION_KEY` is not 64 hex characters. |
| `missing-input` | 2 | `app associate` has no instance: neither `--instance` nor a saved one. Or `app init` needs an answer, there is no terminal to ask in, and its flag is missing. |
| `invalid-input` | 2 | `app init` got a name whose app id would have characters other than letters, numbers and hyphens, or a `--domain` the project's lib-app doesn't offer. The error lists the features it offers. |
| `confirmation-required` | 2 | `app install`, `app upgrade` or `app unassociate` runs without a terminal, `-y` and `--plan`, or `app init` runs without a terminal and `-y` in a folder that isn't empty. |
| `cancelled` | 130 | The user declined a confirmation, or pressed Ctrl-C. |
| `workspace-not-selected` | 1 | aio's config names no App Builder workspace. |
| `instance-plugin-missing` | 1 | No installed plugin answers the instance plugin's hooks. Its next command installs `@adobe/aio-cli-plugin-commerce`. |
| `org-required` | 2 | `app associate` has an instance, and aio has no org selected. |
| `org-mismatch` | 1 | The instance `app associate` would use was saved for another IMS org than the one selected in aio. |
| `not-associated` | 1 | The workspace is not associated with a Commerce instance. |
| `instance-mismatch` | 1 | `--instance` names another instance than the associated one. |
| `association-incomplete` | 1 | The association names no Commerce instance. |
| `not-installable` | 1 | The service refused the installation, and the app is not installed: for example its last upgrade failed. When the app is installed, `install` exits with 0 and `already-installed` instead. |
| `run-not-found` | 3 | The app never ran the operation, so there is no newest run to show. |
| `run-failed` | 1 | A run failed while the command started or followed it. The app's error key is in `details`. |
| CAMS codes | 1, or 3 for a 404 | A refusal or failure of the Commerce App Management Service passes its code through, such as `stale-plan`, `plan-blocked`, `workspace-already-associated`, `commerce-access-denied` or `attempt-not-found`. The `--json` error keeps the service's own code and message in `details.service`. |
| `cams-request-failed` | 1 | The service could not be reached, or answered without a code. |
