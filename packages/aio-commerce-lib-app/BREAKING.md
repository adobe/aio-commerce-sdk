# Breaking Changes

> [!IMPORTANT]
>
> All unreleased changes are planned for the next major release, except for those that remained experimental.

## [Unreleased]

### Breaking Changes

<!-- Internal tracking: https://jira.corp.adobe.com/browse/CEXT-6525 -->

- The generated `app.commerce.config.js`, `app.commerce.manifest.json`, and `configuration-schema.json` compatibility artifacts will be removed, and `#app.commerce.config` will resolve to the root source config for every config format. After the change, importers will receive the input model and must validate it before using it. **Replacement:** import the root `app.commerce.config.*` file as the single source of truth.

### Deprecated

<!-- Internal tracking: https://jira.corp.adobe.com/browse/CEXT-6556 -->

- The `@adobe/aio-commerce-lib-app/management` entrypoint is deprecated and will no longer be exported in the next major.

## Released

### [3.0.0]

- The `aio-commerce-lib-app` CLI binary no longer runs any command. Each command prints what to run instead and exits with code 1, except `hooks postinstall`, which exits with code 0 so installs keep working. **Replacement:** the `aio commerce app` commands of the aio plugin `@adobe/aio-cli-plugin-commerce` (`aio plugins install @adobe/aio-cli-plugin-commerce`). `init` becomes `aio commerce app init`, `generate` becomes `aio commerce app sync`, and `upgrade status` becomes `aio commerce app upgrade status`. Run `aio commerce app migrate` once in each project. It moves the hooks in `ext.config.yaml` to the `aio commerce app hooks` commands and removes `aio-commerce-lib-app hooks postinstall` from the `postinstall` script in `package.json`. Every machine that runs `aio app build` or `aio app deploy`, CI included, needs the plugin installed and an `aio` CLI with `@adobe/aio-cli-plugin-app` 15.0.0 or later, which `@adobe/aio-cli` 12.0.0 ships with.

### [1.8.0]

- `adminUiSdk` config key and `commerce/backend-ui/1` extension point support removed. The generated registration action (`src/commerce-backend-ui-1/.generated/actions/registration/index.js`) and its `pre-app-build` hook are no longer produced. **Replacement:** use `adminUi` and `commerce/backend-ui/2` — see the updated `usage.md`.
- `buildAdminUiSdkExtConfig()` removed from the public API.
- Types removed from the public API: `AdminUiSdkConfiguration`, `AdminUiSdkGridColumns`, `AdminUiSdkRegistration`, `AppConfigWithAdminUiSdk`, `BannerNotification`, `CustomerMassAction`, `CustomFee`, `MenuItem`, `OrderMassAction`, `OrderViewButton`, `ProductMassAction`.
- `hasAdminUiSdk()` removed from the public API.
- `GET /registration` endpoint removed from the app-config runtime action.
