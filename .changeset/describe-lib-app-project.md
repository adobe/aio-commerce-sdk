---
"@adobe/aio-commerce-lib-app": minor
---

Add the `./project` entry point. Its `describeProject` function returns what a project needs to work with the installed version of the library, for the `aio commerce app sync` command, including the variables that its hooks need: `AIO_FAIL_ON_HOOK_ERROR` set to `pre-app-build`, and `AIO_RELOAD_CONFIG_ON_PRE_HOOKS` and `AIO_RELOAD_ENV_ON_PRE_HOOKS` set to `pre-app-build,pre-app-run,pre-app-dev`. The `config` entry point now exports `COMMERCE_APP_CONFIG_DOMAINS`, `COMMERCE_APP_CONFIG_DOMAIN_DEFAULTS` and `hasNamedCommerceAppConfigExports`.
