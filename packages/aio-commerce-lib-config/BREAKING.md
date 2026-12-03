# Breaking Changes

> [!IMPORTANT]
>
> All unreleased changes are planned for the next major release, except for those that remained experimental.

## [Unreleased]

### Breaking Changes (planned)

- The `aio-commerce-lib-config` CLI binary will be removed. **Replacement:** `aio commerce app config encryption setup` and `aio commerce app config encryption doctor`, from the aio plugin `@adobe/aio-cli-plugin-commerce`.

### Deprecated

- The `encryption setup` and `encryption validate` commands of the `aio-commerce-lib-config` CLI binary are deprecated and print a warning when run. They move to `aio commerce app config encryption setup` and `aio commerce app config encryption doctor`, from the aio plugin `@adobe/aio-cli-plugin-commerce`, so the SDK has one CLI.
