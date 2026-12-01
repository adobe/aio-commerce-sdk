---
"@adobe/aio-commerce-lib-app": minor
---

Add the `@adobe/aio-commerce-lib-app/project` entry point. Its `describeProject` function returns what a project needs to work with the installed version of the library, for the `aio commerce app sync` command. The `config` entry point now exports `COMMERCE_APP_CONFIG_DOMAINS`, `COMMERCE_APP_CONFIG_DOMAIN_DEFAULTS` and `hasNamedCommerceAppConfigExports`. The deprecated `postinstall` hook removes itself from `package.json` once the project's hooks call `aio commerce app hooks`.
