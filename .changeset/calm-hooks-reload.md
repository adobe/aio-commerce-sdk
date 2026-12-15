---
"@adobe/aio-commerce-lib-app": minor
---

`init` and the `pre-app-build` hook now set `AIO_RELOAD_CONFIG_ON_PRE_HOOKS` and `AIO_FAIL_ON_HOOK_ERROR` to `pre-app-build` in the project `.env`. With `@adobe/aio-cli-plugin-app` 15 or later, extensions added or removed by the hook take effect in the same build, and a failing hook fails the build. The `pre-app-build` warning about added entries tells when the installed `@adobe/aio-cli` is older than 12 and ignores these variables.
