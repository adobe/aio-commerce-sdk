# How `@adobe/aio-cli-plugin-commerce-api` applies the conventions

The `aio commerce` plugins share one set of conventions for flags, exit codes, errors, `--json`, prompts and output: <https://github.com/adobe-commerce/aio-cli-plugin-commerce/blob/main/CONVENTIONS.md>. This file holds only how this plugin applies them. Each command's `--help` lists its flags, and its source defines its `--json` result and the error codes it throws.

## Results

- The result is the response: its body on stdout as Commerce sent it, or `{ status, body }` with `--json`. A response with GraphQL errors still prints on stdout, since its partial data is part of it, and the command exits with 1.
- An error keeps Commerce's own message as a detail row, and the status and body in `details`. A 401, a 403, and a GraphQL error that refuses the login or the access only guess their cause, so they name it as a question in `possibleCauses`, with no next step. The question is about the token the request carried: aio's login, or the `Authorization` of `-H`.

## Dry runs and confirmations

- `--dry-run` resolves the instance, reads the login and checks the request, then prints the target and the request it would send, and sends nothing.
- No command asks for confirmation. The method or the document on the command line is the request, as in `curl` and `gh api`.

## The instance

- Instances are selected as section 6 of the conventions says, through the instance plugin's `commerce:instance:resolve` hook, with the current folder as the folder whose `.aio` to read. A saved instance must belong to the organization selected in aio.
- When `--instance` didn't name the instance, the command prints it as context rows on stderr before the request, with its source: `selected by this project` or `saved default`.
- The login goes to a PaaS instance only when the resolve hook says it is `saved`. The check runs where the command reads the login, so it comes before any request and before `--dry-run` prints. An `Authorization` from `-H` skips the check, and the login isn't read. A SaaS base URL is always on Adobe's host, so it isn't checked.

## Names and flags

These add to section 9 of the conventions.

- Verbs: the commands are named for the protocol they speak, `http` and `graphql`, as tools that send what the user writes.
- Flags: `--data`, `-H, --header` (repeatable), `--store-view`, `--paginate` and `--timeout`, and on `graphql`, `--admin`, `--store`, `--website`, `-F, --field` (repeatable), `--variables` and `--operation`. `-H` and `-F` are the plugin's only short options besides `-i`, named after `gh api`'s, as the commands copy it.
- The store levels take the Admin's names: `--website`, `--store` for the level between the website and the store view, and `--store-view`. `--store-view` is the code Commerce's `Store` header and the REST path take.
- `--timeout <duration>` takes no `--follow`: these commands wait for one answer, which section 4 of the conventions allows. Running out of time is `commerce-unreachable`, exit 1.
- `--paginate` keeps `gh api`'s name, not `--all`. It is opt-in: without it, a command sends one request. The first page is one request like any other; from the second page on, core's spinner names the page, and a retry renames its phase instead of printing a warning under it.

## Topic

The plugin declares the `commerce` topic with the description the facade gives it, so `aio commerce --help` reads the same when this plugin is installed alone. Change both together.
