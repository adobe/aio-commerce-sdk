---
"@adobe/aio-commerce-lib-app": minor
---

Add the `./project` entry point. Its `describeProject` function returns what a project needs to work with the installed version of the library, for the `aio commerce app sync` command, including the `AIO_FAIL_ON_HOOK_ERROR`, `AIO_RELOAD_CONFIG_ON_PRE_HOOKS` and `AIO_RELOAD_ENV_ON_PRE_HOOKS` variables that its hooks need. The `config` entry point now exports `COMMERCE_APP_CONFIG_DOMAINS`, `COMMERCE_APP_CONFIG_DOMAIN_DEFAULTS` and `hasNamedCommerceAppConfigExports`.
