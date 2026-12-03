---
"@aio-commerce-sdk/scripting-utils": minor
---

Add `readOptionalFile`, `readEnvFile`, `writeEnvValues`, `loadAppActions`, `splitCommands` and `COMMAND_SEPARATOR`, and a `stopDir` option to `detectPackageManager`. `setNodeEnv` is now async, and the `.env` helpers quote a value when it needs quotes to read back as written. `syncImsCredentials` throws a validation error when the workspace credentials or the IMS context in aio's config are invalid. The log file of a detached process is now readable only by your user. Remove `replaceEnvVar` and the `getUserToken` helper of the `aio` entry point.
