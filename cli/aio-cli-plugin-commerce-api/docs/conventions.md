# How `@adobe/aio-cli-plugin-commerce-api` applies the conventions

The `aio commerce` plugins share one set of conventions for flags, exit codes, errors, `--json`, prompts and output: <https://github.com/adobe-commerce/aio-cli-plugin-commerce/blob/main/CONVENTIONS.md>. This file holds only how this plugin applies them. Each command's `--help` lists its flags, and its source defines its `--json` result and the error codes it throws.

## Results

- The result is the response: its body on stdout as Commerce sent it, or `{ status, body }` with `--json`. A response with GraphQL errors still prints on stdout, since its partial data is part of it, and the command exits with 1.
- An error keeps Commerce's own message as a detail row, and the status and body in `details`.

## Dry runs and confirmations

- `--dry-run` resolves the instance, reads the login and checks the request, then prints the target and the request it would send, and sends nothing.
- No command asks for confirmation. The method or the document on the command line is the request, as in `curl` and `gh api`.

## The instance

- Instances are selected as section 6 of the conventions says, through the instance plugin's `commerce:instance:resolve` hook, with the current folder as the folder whose `.aio` to read. A saved instance must belong to the organization selected in aio.
- When `--instance` didn't name the instance, the command prints it as context rows on stderr before the request, with its source: `this folder's .aio` or `saved default`.

## Names and flags

These add to section 9 of the conventions.

- Verbs: the commands are named for the protocol they speak, `http` and `graphql`, as tools that send what the user writes.
- Flags: `--data`, `-H, --header` (repeatable), `--store` and, on `graphql`, `--admin`. `-H` is the plugin's only short option besides `-i`.

## Topic

The plugin declares the `commerce` topic with the description the facade gives it, so `aio commerce --help` reads the same when this plugin is installed alone. Change both together.
