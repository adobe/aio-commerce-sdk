---
"@adobe/aio-commerce-lib-config": major
---

Remove the commands of the `aio-commerce-lib-config` binary. Each command now prints its replacement from the `aio commerce` plugin and exits with code 1.

| Before | After |
| --- | --- |
| `aio-commerce-lib-config encryption setup` | `aio commerce app config encryption setup` |
| `aio-commerce-lib-config encryption validate` | `aio commerce app config encryption doctor` |

To migrate, install the plugin with `aio plugins install @adobe/aio-cli-plugin-commerce` and replace each call in your scripts with the command on the right.
