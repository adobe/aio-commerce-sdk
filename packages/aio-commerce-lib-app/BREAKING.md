# Breaking Changes

> [!IMPORTANT]
>
> All unreleased changes are planned for the next major release, except for those that remained experimental.

## [Unreleased]

### Breaking Changes

<!-- Internal tracking: https://jira.corp.adobe.com/browse/CEXT-6525 -->

- The generated `app.commerce.config.js`, `app.commerce.manifest.json`, and `configuration-schema.json` compatibility artifacts will be removed, and `#app.commerce.config` will resolve to the root source config for every config format. After the change, importers will receive the input model and must validate it before using it. **Replacement:** import the root `app.commerce.config.*` file as the single source of truth.
- The `aio-commerce-lib-app` CLI binary will be removed, with its `hooks` commands and the `postinstall` hook. **Replacement:** the `aio commerce app` commands of the aio plugin `@adobe/aio-cli-plugin-commerce`: `init` becomes `aio commerce app init`, `generate` becomes `aio commerce app sync`, and `upgrade status` becomes `aio commerce app upgrade status`. The App Builder hooks in `ext.config.yaml` call hidden `aio commerce app hooks` commands, so every machine that runs `aio app build` or `aio app deploy`, CI included, needs the plugin installed (`aio plugins install @adobe/aio-cli-plugin-commerce`) and an `aio` CLI with adobe/aio-cli-plugin-app#947, #948 and #949. `aio commerce app sync` rewrites the hooks and removes any `postinstall` entry that is left.

### Deprecated

<!-- Internal tracking: https://jira.corp.adobe.com/browse/CEXT-6556 -->

- The `@adobe/aio-commerce-lib-app/management` entrypoint is deprecated and will no longer be exported in the next major.
- The `init`, `generate` and `upgrade status` commands of the `aio-commerce-lib-app` CLI binary are deprecated and print a warning when run. They move to the `aio commerce app` commands of the aio plugin `@adobe/aio-cli-plugin-commerce`, so the SDK has one CLI.

## Released

### [1.8.0]

- `adminUiSdk` config key and `commerce/backend-ui/1` extension point support removed. The generated registration action (`src/commerce-backend-ui-1/.generated/actions/registration/index.js`) and its `pre-app-build` hook are no longer produced. **Replacement:** use `adminUi` and `commerce/backend-ui/2` — see the updated `usage.md`.
- `buildAdminUiSdkExtConfig()` removed from the public API.
- Types removed from the public API: `AdminUiSdkConfiguration`, `AdminUiSdkGridColumns`, `AdminUiSdkRegistration`, `AppConfigWithAdminUiSdk`, `BannerNotification`, `CustomerMassAction`, `CustomFee`, `MenuItem`, `OrderMassAction`, `OrderViewButton`, `ProductMassAction`.
- `hasAdminUiSdk()` removed from the public API.
- `GET /registration` endpoint removed from the app-config runtime action.
