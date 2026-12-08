# How `@adobe/aio-cli-plugin-commerce-app` applies the conventions

The `aio commerce` plugins share one set of conventions for flags, exit codes, errors, `--json`, prompts and output: <https://github.com/adobe-commerce/aio-cli-plugin-commerce/blob/main/CONVENTIONS.md>. This file holds only how this plugin applies them, and the rules of its own. The code is the source of truth for the details: each command's `--help` lists its flags, and the command's source defines its `--json` result and the error codes it throws.

## Results and exit codes

- A command has `--json` when a script uses its result, and `--help` shows which ones do. Elsewhere the exit code is the result. The hidden commands that App Builder and the background process run have none.
- The `--json` result of `install`, `upgrade` and `unassociate` says how the command ended in `outcome`, with the values of section 1 of the conventions. A run the command joins, and an app already where the command would take it, are `unchanged`. The run's state stays in `run.status`, and what else the command learned sits next to `outcome`. The `status` commands change nothing, so their result has no `outcome`.
- Exit code 0 covers a state that already holds, such as an app that is already installed or current, a workspace already associated with the same instance, or a valid encryption key already set. Exit code 1 covers a state that differs from what the command needs, such as a workspace that isn't associated or is associated with another instance, an app that isn't installed, a plan with a blocking issue or a plan that is no longer current. Exit code 3 means the extension or the run does not exist.
- Errors print as [section 2 of the conventions](https://github.com/adobe-commerce/aio-cli-plugin-commerce/blob/main/CONVENTIONS.md#2-exit-codes-and-errors) says. A refusal or failure of the Commerce App Management Service passes its code through, with 3 as the exit code for a 404, except a run the service can't find, which is `run-not-found`. The error keeps the service's own code and message in `details.service`. A refusal prints the plugin's own message.
- `app info` collects its facts at the same time, under a spinner on a terminal, and prints them as rows. It exits with 0 inside a project, whatever it can't read, and under `--json` a fact it can't read holds the error in its place.

## Prompts and confirmations

- `app init` sets up the folder its path argument names, else the current folder; it never walks up to a parent project. On a terminal without the argument it asks which folder, offering the current one. It shows the folder before it writes anything. When the folder isn't empty, or is inside another app project, it asks once more before it writes anything, with No as the default, whether the folder came from the argument or the question. Inside another app project it first warns and names that project's root. `-y` skips that question, and without a terminal such a folder needs `-y`.
- `app init` prompts only for an answer whose flag is missing, and checks every answer before it writes or installs anything. The domains it offers come from the project's lib-app, so it asks for them, and checks a given one, once lib-app is installed. On a terminal it asks for the name and the format first.
- Bare `install`, `upgrade` and `unassociate` make a new plan and print it. A plan with a blocking issue stops before anything starts. On a terminal they ask before they start that plan, and `-y` skips the question. A plan can also clean up what drifted from the app's config, so without a terminal they need `-y` or `--plan`, and refuse before they make a plan. When they refuse, the command that starts a reviewed plan with `--plan` comes first among the next steps.
- `--plan <id>` starts from the plan that the command's `preview` printed. The id is the approval of a reviewed plan, so it never asks. `install`, `upgrade` and `unassociate` have no `--dry-run`: their `preview` shows what they would do. Every preview stores the app's pending plan in place of any earlier one, so a plan id from an earlier preview is refused as no longer current, and an upgrade preview also records on the service that an upgrade is available. `associate --dry-run` asks the service to validate the association, which changes nothing.
- `app migrate` runs every migration whose old state it finds, with no confirmation, since each one changes only local files and leaves a working project. It names each migration it ran, records none, and exits with 0 when nothing applies. It takes no migration id: a migration that doesn't apply changes nothing.
- `app sync` and `app migrate` preview with `--dry-run` as section 5 of the conventions says, one change per file, package, variable or `.aio` entry for `sync`, and one per migration with the files it would change for `migrate`. The package manager's output goes to stderr.

## The instance and the association

- The app project's App Builder workspace is associated with a Commerce instance in the Commerce App Management Service. The project's `.aio` records that instance, so the `aio commerce` commands use it in the project.
- Instances are selected as [section 6 of the conventions](https://github.com/adobe-commerce/aio-cli-plugin-commerce/blob/main/CONVENTIONS.md#6-instance-selection-and-login) says, through the instance plugin's `commerce:instance:resolve` hook, with the project's root as the folder. `--instance` takes what the hook takes, and the hook's errors keep the instance plugin's codes.
- The association is the source of truth for the commands that act on it: `install`, `upgrade`, `unassociate` and `doctor` act on the associated instance, `--instance` must match it, and they never fall back to the saved default. Without `--instance`, they and `sync` don't fail when the hook does: they warn with its message and next step, and go on with the associated instance.
- `associate` uses `--instance`, else the instance the hook resolves for the project, when it belongs to the organization selected in aio. In CI, pass `--instance`.
- `associate` and the commands that act on the association print the instance and where it came from before they change anything, unless `--instance` named it. Their `--json` result names the workspace and the instance in its target, the instance being null when `unassociate` finds no association. When `.aio` records another instance than the associated one, or records one while the workspace has no association, they warn once, naming `aio commerce app sync`; `unassociate` clears a leftover instance instead. Otherwise, when the saved default is another instance, they warn once, naming both.
- Only `associate`, `unassociate` and `sync` write the instance into `.aio`, through the instance plugin's `commerce:instance:bind` hook. `associate` records it once the service has the association, also when the association was already there. When it can't, it keeps the association, warns and names `aio commerce app sync`. `unassociate` clears it once the association is removed or when there is none, and the background process does so when it removes the association. `sync` records the associated instance when `.aio` has none or another one, and clears it when the workspace has no association. It skips this step when no workspace is selected, and warns without failing when it can't read the association or change `.aio`.
- The workspace and its organization come from the project's `.aio` file, or the `AIO_PROJECT_*` variables in CI. The token comes from aio's login, as section 6 of the conventions says.
- `app doctor` and `app info` never start aio's browser login. Logged out, the login check fails with `aio login` as its next step, and the checks of the project's files still run. They also run in a project whose dependencies are not installed: the lib-app check fails with the project's install command, and the facts that need lib-app are unreadable.

## Runs

- `install` and `upgrade` return once the run has begun, and `unassociate` follows it by default, since it removes the association after the uninstallation. Following a run, its `--timeout` and Ctrl-C work as [section 4 of the conventions](https://github.com/adobe-commerce/aio-cli-plugin-commerce/blob/main/CONVENTIONS.md#4-long-running-operations) says. A start that finds a run of the same operation in progress says so, joins that run and exits with 0.
- Every start, with or without `--follow`, leaves a background process that follows the run after the command ends and logs to a file in the temp folder. After an uninstallation it removes the association. It doesn't start in CI, where nothing outlives the job, so a start without `--follow` warns there that nothing records how the run ends.
- `status` shows the run its id names, else the newest run of its operation for the workspace, also from an association the workspace no longer has, such as the one `unassociate` removed. A workspace that has no association, removed or not, is `not-associated`. `status` syncs a run of the association once, which records its progress in the service, only reads a run of a removed association, and prints it without waiting. It exits with 0 whatever the run's state, a failed run included. With `--follow` it syncs the run until it ends and exits as the start would. The `post-app-deploy` hook follows its upgrade the same way. A run that fails while a command follows it names the failed step, the app's message and the command that reads the app's logs.

## Names and flags

These add to section 9 of the conventions.

| Noun | Use | Never |
| --- | --- | --- |
| app project | The folder of an App Builder app. "App Builder project" in full when the Console project is meant. | Commerce project, project alone |

Verbs: `associate` connects the app project's workspace to an instance, and `unassociate` uninstalls the app and removes that connection. `sync` brings the project's files in line with its app config, and `migrate` moves a project from the old library binaries. `preview` makes a plan without starting it.

Flags: `--plan <id>` on `install`, `upgrade` and `unassociate`, and `--extension <id>` on `sync` and the hooks, which also read it from the `EXTENSION` variable that App Builder sets. The plugin adds no short option.

## Topic and environment

- The plugin declares the `commerce` topic with the description the facade gives it, so `aio commerce --help` reads the same when this plugin is installed alone. Change both together.
- `aio config set cli.env stage`, or `AIO_CLI_ENV=stage`, calls the stage service. `AIO_COMMERCE_APP_MANAGEMENT_SERVICE_URL` overrides the service's URL.
