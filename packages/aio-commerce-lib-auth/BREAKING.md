# Breaking Changes

> [!IMPORTANT]
>
> All unreleased changes are planned for the next major release, except for those that remained experimental.

## [Unreleased]

### Breaking Changes (planned)

- The fallback in `resolveImsAuthParams` for manually wired `AIO_COMMERCE_AUTH_IMS_*` OAuth Server-to-Server credentials will be removed. **Replacement:** annotate actions with `include-ims-credentials: true` and call `resolveImsAuthParams(params)` to consume the injected credentials. This does not affect forwarding an existing token with `AIO_COMMERCE_AUTH_IMS_TOKEN` / `AIO_COMMERCE_AUTH_IMS_API_KEY`, or Commerce Integration credentials.

### Deprecated

- Manually wiring `AIO_COMMERCE_AUTH_IMS_*` OAuth Server-to-Server credentials is deprecated in favor of the `include-ims-credentials: true` action annotation. The fallback remains temporarily for compatibility and is planned for removal in the next major release.

## Released

### [2.0.0]

- The `aio-commerce-lib-auth` CLI binary no longer runs any command. `sync-ims-credentials` prints what to do instead and exits with code 1. **Replacement:** add the `include-ims-credentials: true` annotation to each action that needs the OAuth Server-to-Server credentials, and call `resolveImsAuthParams(params)` in it.
