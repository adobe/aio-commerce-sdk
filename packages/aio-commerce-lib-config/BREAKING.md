# Breaking Changes

> [!IMPORTANT]
>
> All unreleased changes are planned for the next major release, except for those that remained experimental.

## [Unreleased]

No unreleased breaking changes.

## Released

### [2.0.0]

- The `aio-commerce-lib-config` CLI binary no longer runs any command. `encryption setup` and `encryption validate` print what to run instead and exit with code 1. **Replacement:** `aio commerce app config encryption setup` and `aio commerce app config encryption doctor`, from the aio plugin `@adobe/aio-cli-plugin-commerce` (`aio plugins install @adobe/aio-cli-plugin-commerce`).
