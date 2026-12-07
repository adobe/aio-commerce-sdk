---
"@adobe/aio-commerce-lib-app": major
---

Remove the commands of the `aio-commerce-lib-app` binary. Each command now prints its replacement from the `aio commerce` plugin and exits with code 1, except `hooks postinstall`, which exits with code 0 so that installs keep working.

| Before | After |
| --- | --- |
| `aio-commerce-lib-app init` | `aio commerce app init` |
| `aio-commerce-lib-app generate <target>` | `aio commerce app sync` |
| `aio-commerce-lib-app hooks <hook>` | `aio commerce app migrate`, once |
| `aio-commerce-lib-app hooks postinstall` | `aio commerce app migrate`, once |
| `aio-commerce-lib-app upgrade status [run-id]` | `aio commerce app upgrade status [run-id]` |
| `aio-commerce-lib-app upgrade watch <ext> <run>` | `aio commerce app upgrade status <run-id> --follow` |

To migrate, install the plugin with `aio plugins install @adobe/aio-cli-plugin-commerce` wherever the app builds, then run `aio commerce app migrate` once in each project. It moves the hooks in each `ext.config.yaml` to the `aio commerce app hooks` commands and removes `aio-commerce-lib-app hooks postinstall` from the `postinstall` script in `package.json`.
