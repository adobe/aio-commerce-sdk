# @adobe/aio-commerce-lib-config

## 1.10.0

### Minor Changes

- [#807](https://github.com/adobe/aio-commerce-sdk/pull/807) [`39206c7`](https://github.com/adobe/aio-commerce-sdk/commit/39206c7ad2c33eec537d4cfa54e7d45b4a73a1c7) Thanks [@asalloum5](https://github.com/asalloum5)! - Support `requiredFor` validation when saving business configuration values and before installation or upgrade. Add `filterConfigurationFields` to find schema fields by their effective value in a scope (global by default), and `isNonEmptyConfigurationValue` to check whether a value is empty.

- [#798](https://github.com/adobe/aio-commerce-sdk/pull/798) [`9b2bae1`](https://github.com/adobe/aio-commerce-sdk/commit/9b2bae1b6a20e6830a697c1fe65ea4617dcd719c) Thanks [@asalloum5](https://github.com/asalloum5)! - Add a read-only business configuration audit showing changed fields, non-sensitive before/after values, and application-supplied actor metadata.

  Sensitive values are redacted before audit persistence. Audit storage failures are reported explicitly when live configuration has already been saved.

### Patch Changes

- Updated dependencies [[`5763fae`](https://github.com/adobe/aio-commerce-sdk/commit/5763faeac0546809a4e468d23d2dab320a75d1ca)]:
  - @adobe/aio-commerce-lib-core@1.4.1
  - @adobe/aio-commerce-lib-api@1.5.1

## 1.9.0

### Minor Changes

- [#770](https://github.com/adobe/aio-commerce-sdk/pull/770) [`9b6e61c`](https://github.com/adobe/aio-commerce-sdk/commit/9b6e61ceed9c45ae415c37b401272f09d4c75759) Thanks [@obarcelonap](https://github.com/obarcelonap)! - Add support for Node.js 26.

### Patch Changes

- [#793](https://github.com/adobe/aio-commerce-sdk/pull/793) [`a066916`](https://github.com/adobe/aio-commerce-sdk/commit/a066916918f9d3ff66affc7783c743c34a02f263) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Make clearing a config entry (including `setSystemConfigByKey(key, null)`) succeed when `aio-lib-files` throws `ERROR_FILE_NOT_EXISTS`.

- [#803](https://github.com/adobe/aio-commerce-sdk/pull/803) [`e56dd61`](https://github.com/adobe/aio-commerce-sdk/commit/e56dd614586f4a335d0fbc373a5cd2e07fa3db48) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Clear cached configuration in every `aio-lib-state` region that is available, so a region that cannot be initialized (such as any region but `amer` on stage) no longer leaves stale entries behind. Clearing a config entry, including `setSystemConfigByKey(key, null)`, now throws when a region's cached entry cannot be removed, instead of logging at debug level and succeeding. Writes still succeed and log a warning.

- [#792](https://github.com/adobe/aio-commerce-sdk/pull/792) [`6dbdf71`](https://github.com/adobe/aio-commerce-sdk/commit/6dbdf711a6fdf6f38794dc74a0a9e16146c5d771) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Export `package.json` so `@adobe/aio-commerce-lib-config/package.json` can be imported.
- Updated dependencies [[`9b6e61c`](https://github.com/adobe/aio-commerce-sdk/commit/9b6e61ceed9c45ae415c37b401272f09d4c75759)]:
  - @adobe/aio-commerce-lib-api@1.5.0
  - @adobe/aio-commerce-lib-core@1.4.0

## 1.8.1

### Patch Changes

- [#691](https://github.com/adobe/aio-commerce-sdk/pull/691) [`cda4f20`](https://github.com/adobe/aio-commerce-sdk/commit/cda4f206c9cd1877046f5a2196fa60478d35dfb9) Thanks [@obarcelonap](https://github.com/obarcelonap)! - Invalidate the configuration cache in every `aio-lib-state` region when a config value changes, preventing stale reads from action instances routed to a different region than the one that made the change.
- Updated dependencies [[`d78221e`](https://github.com/adobe/aio-commerce-sdk/commit/d78221e01894d2209b7864aca6a5fbfab93c7192), [`395eb22`](https://github.com/adobe/aio-commerce-sdk/commit/395eb22da7646944d5e5f02e1517dc23cc3ebfe6), [`9145e82`](https://github.com/adobe/aio-commerce-sdk/commit/9145e822b17b99465bfee649fae69d61c11bc0ab)]:
  - @adobe/aio-commerce-lib-api@1.4.1
  - @adobe/aio-commerce-lib-core@1.3.0

## 1.8.0

### Minor Changes

- [#650](https://github.com/adobe/aio-commerce-sdk/pull/650) [`f3ea3a6`](https://github.com/adobe/aio-commerce-sdk/commit/f3ea3a64ac59c978f28865274fa282ec991ea529) Thanks [@jcuerdo](https://github.com/jcuerdo)! - Add a `RecordedSchemaBusinessConfig` schema (and matching `RecordedBusinessConfig` type) that accepts `dynamicList` fields recovered from storage without their `options`/`default` functions, since those cannot survive a JSON round trip.

### Patch Changes

- Updated dependencies [[`1837df1`](https://github.com/adobe/aio-commerce-sdk/commit/1837df107bd2b8d2211f77438a07b6e7ee0af03e)]:
  - @adobe/aio-commerce-lib-api@1.4.0

## 1.7.0

### Minor Changes

- [#650](https://github.com/adobe/aio-commerce-sdk/pull/650) [`f3ea3a6`](https://github.com/adobe/aio-commerce-sdk/commit/f3ea3a64ac59c978f28865274fa282ec991ea529) Thanks [@jcuerdo](https://github.com/jcuerdo)! - Add a `RecordedSchemaBusinessConfig` schema (and matching `RecordedBusinessConfig` type) that accepts `dynamicList` fields recovered from storage without their `options`/`default` functions, since those cannot survive a JSON round trip.

## 1.6.1

### Patch Changes

- Updated dependencies []:
  - @adobe/aio-commerce-lib-api@1.3.1

## 1.6.0

### Minor Changes

- [#511](https://github.com/adobe/aio-commerce-sdk/pull/511) [`caed6d5`](https://github.com/adobe/aio-commerce-sdk/commit/caed6d5cbc526bc980221a06a59542427752a1ab) Thanks [@vinayrao2000](https://github.com/vinayrao2000)! - Add `getSystemConfigByKey` and `setSystemConfigByKey` to store and retrieve generic SDK system configuration under a dedicated `system.*` namespace. Both accept an optional `ttlSeconds` argument to control the cache lifetime (defaults to 24 hours).

### Patch Changes

- Updated dependencies [[`19400fb`](https://github.com/adobe/aio-commerce-sdk/commit/19400fbdfc03c5bbfc30f995a2acdd4272c5e032), [`ce7768e`](https://github.com/adobe/aio-commerce-sdk/commit/ce7768e0ddc6ca35ad6ccec60f584c8bb5a743f0), [`4396a64`](https://github.com/adobe/aio-commerce-sdk/commit/4396a647ad22dba063cdf03a16e04aef9387212f), [`e85bec4`](https://github.com/adobe/aio-commerce-sdk/commit/e85bec40f1eaa91dd6bb7bc6954b2ecfc3ea4029), [`413da36`](https://github.com/adobe/aio-commerce-sdk/commit/413da36dcd83e5a41c194f5af50611097659e725)]:
  - @adobe/aio-commerce-lib-core@1.2.0
  - @adobe/aio-commerce-lib-api@1.3.0

## 1.5.1

### Patch Changes

- [#490](https://github.com/adobe/aio-commerce-sdk/pull/490) [`9b41376`](https://github.com/adobe/aio-commerce-sdk/commit/9b413761fd857a2e75c3f5210efb83ce2b1b4b6e) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Fix an issue where the configured cache was not being set when caching values in `@adobe/aio-lib-state`. Also, correct an annotation that was mistakenly affirming that the cache timeout needs to be specified in milliseconds, while it must be in seconds.

## 1.5.0

### Minor Changes

- [#455](https://github.com/adobe/aio-commerce-sdk/pull/455) [`705b3b8`](https://github.com/adobe/aio-commerce-sdk/commit/705b3b89b2bb0f1cee421434be4bc92b71ddc0a9) Thanks [@asalloum5](https://github.com/asalloum5)! - Add `byWebsiteId(id)`, `byStoreId(id)`, and `byStoreViewId(id)` selectors for `getConfiguration`, `getConfigurationByKey`, and `setConfiguration`. Each helper looks up a configuration scope by the numeric ID returned by the Commerce REST API (`/V1/store/websites`, `/V1/store/storeGroups`, `/V1/store/storeViews`).

- [#438](https://github.com/adobe/aio-commerce-sdk/pull/438) [`fbc70ea`](https://github.com/adobe/aio-commerce-sdk/commit/fbc70ea680e5f0f7da10fc1771e5327806aad4bc) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Add `dynamicList` field type for business configuration schemas. List options (and an optional `default`) can be supplied as factory functions that receive the runtime action params. New `resolveBusinessConfigSchema` and `hasDynamicSchema` helpers, and a new `ResolvedBusinessConfigSchema` type for the post-resolution shape.

### Patch Changes

- [#453](https://github.com/adobe/aio-commerce-sdk/pull/453) [`fb28949`](https://github.com/adobe/aio-commerce-sdk/commit/fb2894915c6fa411ed24f3501a7fc600e4eb88ee) Thanks [@jcuerdo](https://github.com/jcuerdo)! - Config field descriptions now support Markdown links (`[label](url)`). Links must use http(s) URLs; non-http(s) URLs cause a validation error.

- Updated dependencies [[`ec2d426`](https://github.com/adobe/aio-commerce-sdk/commit/ec2d4262166bde68a434025667f38609313ad712)]:
  - @adobe/aio-commerce-lib-api@1.2.1
  - @adobe/aio-commerce-lib-core@1.1.1

## 1.4.0

### Minor Changes

- [#345](https://github.com/adobe/aio-commerce-sdk/pull/345) [`38adb09`](https://github.com/adobe/aio-commerce-sdk/commit/38adb09e1e2bd1b8fa764ecc2e0d21ecc0071ca7) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Drop Node 20 support (EOL April 2026).

### Patch Changes

- Updated dependencies [[`38adb09`](https://github.com/adobe/aio-commerce-sdk/commit/38adb09e1e2bd1b8fa764ecc2e0d21ecc0071ca7)]:
  - @adobe/aio-commerce-lib-api@1.2.0
  - @adobe/aio-commerce-lib-core@1.1.0

## 1.3.0

### Minor Changes

- [#418](https://github.com/adobe/aio-commerce-sdk/pull/418) [`402948e`](https://github.com/adobe/aio-commerce-sdk/commit/402948eaeaba09ecd8397ed3b9b7ba1c8f6114c4) Thanks [@vinayrao2000](https://github.com/vinayrao2000)! - Add optional `env` property on business configuration schema fields to scope them to specific Commerce environments (`"paas"`, `"saas"`).

- [#392](https://github.com/adobe/aio-commerce-sdk/pull/392) [`9ccbbde`](https://github.com/adobe/aio-commerce-sdk/commit/9ccbbdeb7bfca645d1b2b5750b18f36a16f59d82) Thanks [@asalloum5](https://github.com/asalloum5)! - Support new `boolean` property type

### Patch Changes

- [#405](https://github.com/adobe/aio-commerce-sdk/pull/405) [`775860b`](https://github.com/adobe/aio-commerce-sdk/commit/775860bdf654b2fedeffeaa328a110dfc10daa85) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Removed organization scope from the `bin` entrypoint.

- [#403](https://github.com/adobe/aio-commerce-sdk/pull/403) [`dd249cc`](https://github.com/adobe/aio-commerce-sdk/commit/dd249cca536e4a26ae6fff042e6e776f81dcc608) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Fix `encryption setup` failing when the target `.env` file does not exist, the file is now created if missing.

- Updated dependencies [[`aeb0411`](https://github.com/adobe/aio-commerce-sdk/commit/aeb0411521c0cd8bc9e878beb160eeb92e98d090)]:
  - @adobe/aio-commerce-lib-api@1.1.0

## 1.2.0

### Minor Changes

- [#387](https://github.com/adobe/aio-commerce-sdk/pull/387) [`0803ecb`](https://github.com/adobe/aio-commerce-sdk/commit/0803ecb143ee6a0e6d4113cb380d625e20ee4e2f) Thanks [@obarcelonap](https://github.com/obarcelonap)! - Add support for unset configuration values.

## 1.1.0

### Minor Changes

- [#363](https://github.com/adobe/aio-commerce-sdk/pull/363) [`eeef589`](https://github.com/adobe/aio-commerce-sdk/commit/eeef589461f9bd684ed1fcf23ff97dfeba88723e) Thanks [@obarcelonap](https://github.com/obarcelonap)! - Schema management has been refactored to use a simple in-memory global state instead of persisting schemas to files and caching them. The `initialize()` function must now be called with a schema before using configuration functions. Previously, schemas were persisted to files and could be reused across restarts, making initialization optional.

### Patch Changes

- [#362](https://github.com/adobe/aio-commerce-sdk/pull/362) [`fe79660`](https://github.com/adobe/aio-commerce-sdk/commit/fe79660a9f010b5651f36e4e9d85bb11fc856296) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Fix a bug where the default value of the `level` in a scope selector was not used when a `level` was not given

- [#362](https://github.com/adobe/aio-commerce-sdk/pull/362) [`fe79660`](https://github.com/adobe/aio-commerce-sdk/commit/fe79660a9f010b5651f36e4e9d85bb11fc856296) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Fix an issue with the CLI commands were `process.cwd` was not correctly being used as a fallback when the project root dir can't be found

- [#376](https://github.com/adobe/aio-commerce-sdk/pull/376) [`3e4b765`](https://github.com/adobe/aio-commerce-sdk/commit/3e4b7657cd34ff45317d29067846a4a113a3d37f) Thanks [@obarcelonap](https://github.com/obarcelonap)! - Validate edge cases when decrypting

## 1.0.3

### Patch Changes

- Updated dependencies []:
  - @adobe/aio-commerce-lib-api@1.0.1

## 1.0.2

### Patch Changes

- [#317](https://github.com/adobe/aio-commerce-sdk/pull/317) [`452dc94`](https://github.com/adobe/aio-commerce-sdk/commit/452dc940a6f9ea48b63260dfb80830b7bee0ec79) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Fix a bug where `getConfigurationByKey` always required an `encryptionKey` even when querying fields that are not of type `password`.

## 1.0.1

### Patch Changes

- [#297](https://github.com/adobe/aio-commerce-sdk/pull/297) [`0e99a06`](https://github.com/adobe/aio-commerce-sdk/commit/0e99a0645d284f4d05dd1859ccad4d958268d576) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Ensure all properties in business config schema have default values

## 1.0.0

### Major Changes

- [#271](https://github.com/adobe/aio-commerce-sdk/pull/271) [`0170e73`](https://github.com/adobe/aio-commerce-sdk/commit/0170e7340d28367a6f001c9b2ff7e1ec0874a49b) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Remove `setGlobalLibConfigOptions`, now options are passed per-operation only. Introduce `initialize` as a safeguard for the library to work as expected.

- [#294](https://github.com/adobe/aio-commerce-sdk/pull/294) [`6d5b16a`](https://github.com/adobe/aio-commerce-sdk/commit/6d5b16a7659ab0d83b251921ac478ff7faf0d4e5) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - General Availability (GA) release of the Adobe Commerce SDK and all libraries.

- [#271](https://github.com/adobe/aio-commerce-sdk/pull/271) [`0170e73`](https://github.com/adobe/aio-commerce-sdk/commit/0170e7340d28367a6f001c9b2ff7e1ec0874a49b) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Make `unsyncCommerceScopes` return an object with `unsynced` property.

- [#266](https://github.com/adobe/aio-commerce-sdk/pull/266) [`3398078`](https://github.com/adobe/aio-commerce-sdk/commit/33980787b7874a3615b5946b76af1af36153cf76) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Remove `schema validate` command and move encryption key generation logic in it to `encryption setup` command

### Patch Changes

- [#267](https://github.com/adobe/aio-commerce-sdk/pull/267) [`8642288`](https://github.com/adobe/aio-commerce-sdk/commit/8642288be4efd44b375d47e7cb75adb038c08334) Thanks [@jnatherley](https://github.com/jnatherley)! - Implements a rolldown plugin to correctly externalize transitive dependencies of private packages during build, but keep the source code of those same packages bundled.

- [#271](https://github.com/adobe/aio-commerce-sdk/pull/271) [`0170e73`](https://github.com/adobe/aio-commerce-sdk/commit/0170e7340d28367a6f001c9b2ff7e1ec0874a49b) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Export `validateEncryptionKey` helper

- [#269](https://github.com/adobe/aio-commerce-sdk/pull/269) [`a502120`](https://github.com/adobe/aio-commerce-sdk/commit/a502120d8c16fdc1ed4afc579c5cfd79ec56c8e0) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Use a safe CLI wrapper to ensure binaries can always be linked

- Updated dependencies [[`8642288`](https://github.com/adobe/aio-commerce-sdk/commit/8642288be4efd44b375d47e7cb75adb038c08334), [`6d5b16a`](https://github.com/adobe/aio-commerce-sdk/commit/6d5b16a7659ab0d83b251921ac478ff7faf0d4e5), [`6d5b16a`](https://github.com/adobe/aio-commerce-sdk/commit/6d5b16a7659ab0d83b251921ac478ff7faf0d4e5)]:
  - @adobe/aio-commerce-lib-core@1.0.0
  - @adobe/aio-commerce-lib-api@1.0.0

## 0.13.2

### Patch Changes

- Updated dependencies [[`7cb9252`](https://github.com/adobe/aio-commerce-sdk/commit/7cb9252736acd34f5490e2dc940b74a7ec40f17c)]:
  - @adobe/aio-commerce-lib-app@0.3.2

## 0.13.1

### Patch Changes

- Updated dependencies [[`dbfb82f`](https://github.com/adobe/aio-commerce-sdk/commit/dbfb82fe4af72fe760df005506bec9f9927bbafc)]:
  - @adobe/aio-commerce-lib-app@0.3.1

## 0.13.0

### Minor Changes

- [#259](https://github.com/adobe/aio-commerce-sdk/pull/259) [`f05088d`](https://github.com/adobe/aio-commerce-sdk/commit/f05088dfb3392bb8d6c41cdc4216dc40f94ae705) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - [BREAKING] Remove all CLI commands except for `validate schema`.

### Patch Changes

- Updated dependencies [[`d437000`](https://github.com/adobe/aio-commerce-sdk/commit/d4370008bafe2540ff654bdab1381beab4be85e1), [`f05088d`](https://github.com/adobe/aio-commerce-sdk/commit/f05088dfb3392bb8d6c41cdc4216dc40f94ae705)]:
  - @adobe/aio-commerce-lib-app@0.3.0

## 0.12.0

### Minor Changes

- [#226](https://github.com/adobe/aio-commerce-sdk/pull/226) [`3167595`](https://github.com/adobe/aio-commerce-sdk/commit/3167595c3b276833c4516524b3f829f4e5e419df) Thanks [@jcuerdo](https://github.com/jcuerdo)! - Implement Unsync Commerce Scopes action

- [#244](https://github.com/adobe/aio-commerce-sdk/pull/244) [`76105e4`](https://github.com/adobe/aio-commerce-sdk/commit/76105e4255704a35db634e62a8519328d5295121) Thanks [@jcuerdo](https://github.com/jcuerdo)! - Explicitly throw exception in case of failure

- [#240](https://github.com/adobe/aio-commerce-sdk/pull/240) [`888ee1d`](https://github.com/adobe/aio-commerce-sdk/commit/888ee1d79c3c035eb715506c9a45329e8ea5001e) Thanks [@jcuerdo](https://github.com/jcuerdo)! - Fix CONFIG_ENCRYPTION_KEY misusage in set-configuration action

### Patch Changes

- Updated dependencies [[`b3b41f5`](https://github.com/adobe/aio-commerce-sdk/commit/b3b41f576cf0341bbb4a19bb534bfe35fb562aad), [`f6663ff`](https://github.com/adobe/aio-commerce-sdk/commit/f6663ffd2a508ac0128ef8fc573ed1c10427a836), [`50c5538`](https://github.com/adobe/aio-commerce-sdk/commit/50c553809c7c699026d4952487295f5c25b7d1f0), [`24b391f`](https://github.com/adobe/aio-commerce-sdk/commit/24b391f911a64786df0e6ef695d6baaf4c467ea2), [`74eae28`](https://github.com/adobe/aio-commerce-sdk/commit/74eae28a3a3145452cf9051ef6b51c1aa84ece96), [`b3b41f5`](https://github.com/adobe/aio-commerce-sdk/commit/b3b41f576cf0341bbb4a19bb534bfe35fb562aad), [`3fc7bfe`](https://github.com/adobe/aio-commerce-sdk/commit/3fc7bfe523092c10edabc017a0b3cbeb0fbee383), [`2707605`](https://github.com/adobe/aio-commerce-sdk/commit/2707605b914b7aab3f7700f845bc8e27f48958ca), [`4a9a407`](https://github.com/adobe/aio-commerce-sdk/commit/4a9a407e8141687e7507ba1f4bc85bfb3e4a144e), [`9566d2b`](https://github.com/adobe/aio-commerce-sdk/commit/9566d2b7c19c583e090be87c297384d1a49449b5), [`b3b41f5`](https://github.com/adobe/aio-commerce-sdk/commit/b3b41f576cf0341bbb4a19bb534bfe35fb562aad), [`b7fb4da`](https://github.com/adobe/aio-commerce-sdk/commit/b7fb4da5b8a9f468d4c33a25194dcc0a6e4d16a1)]:
  - @adobe/aio-commerce-lib-app@0.2.0
  - @adobe/aio-commerce-lib-core@0.6.1
  - @adobe/aio-commerce-lib-api@0.6.1

## 0.11.1

### Patch Changes

- Updated dependencies [[`43cd7d1`](https://github.com/adobe/aio-commerce-sdk/commit/43cd7d16ae676e59ee501ccbe89a38c20d777740)]:
  - @adobe/aio-commerce-lib-api@0.6.0
  - @adobe/aio-commerce-lib-app@0.1.1

## 0.11.0

### Minor Changes

- [#215](https://github.com/adobe/aio-commerce-sdk/pull/215) [`7e05220`](https://github.com/adobe/aio-commerce-sdk/commit/7e052205268a0194453999989116b6a35959ea57) Thanks [@jcuerdo](https://github.com/jcuerdo)! - Rename the `base_url` input parameter of `sync-commerce-scopes` and remove the possibility to get if from `.env`. Add new input for specifying the commerce flavor.

### Patch Changes

- [#224](https://github.com/adobe/aio-commerce-sdk/pull/224) [`ac46985`](https://github.com/adobe/aio-commerce-sdk/commit/ac46985186961c65eddc6be3200dbe1e00369055) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Remove need of env parameters by implementing IMS token forwarding

- Updated dependencies [[`f2b6f34`](https://github.com/adobe/aio-commerce-sdk/commit/f2b6f34709a5adcca93b852b5855cb6b1c852312), [`ac46985`](https://github.com/adobe/aio-commerce-sdk/commit/ac46985186961c65eddc6be3200dbe1e00369055), [`f2b6f34`](https://github.com/adobe/aio-commerce-sdk/commit/f2b6f34709a5adcca93b852b5855cb6b1c852312), [`ac46985`](https://github.com/adobe/aio-commerce-sdk/commit/ac46985186961c65eddc6be3200dbe1e00369055), [`ac46985`](https://github.com/adobe/aio-commerce-sdk/commit/ac46985186961c65eddc6be3200dbe1e00369055)]:
  - @adobe/aio-commerce-lib-core@0.6.0
  - @adobe/aio-commerce-lib-api@0.5.0
  - @adobe/aio-commerce-lib-app@0.1.1

## 0.10.0

### Minor Changes

- [#192](https://github.com/adobe/aio-commerce-sdk/pull/192) [`72253b5`](https://github.com/adobe/aio-commerce-sdk/commit/72253b54e5393ed525a692b0618235c68a3a9556) Thanks [@emartinpalomas](https://github.com/emartinpalomas)! - Allow sync-commerce-scopes action to accept base_url from request parameter with .env fallback

- [#189](https://github.com/adobe/aio-commerce-sdk/pull/189) [`fae57e2`](https://github.com/adobe/aio-commerce-sdk/commit/fae57e23d9d8fd6caf896e08fb2d09da9ce78bb9) Thanks [@emartinpalomas](https://github.com/emartinpalomas)! - Add password field encryption support with automatic key generation and AES-256-GCM encryption

### Patch Changes

- [#196](https://github.com/adobe/aio-commerce-sdk/pull/196) [`ca14df8`](https://github.com/adobe/aio-commerce-sdk/commit/ca14df8d1b351e09cbd41c5315f7e34a2daa0394) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Refactor to use recently migrated package `@adobe/aio-commerce-lib-app` instead of `@adobe/aio-commerce-lib-extensibility`

- [#193](https://github.com/adobe/aio-commerce-sdk/pull/193) [`509eb85`](https://github.com/adobe/aio-commerce-sdk/commit/509eb857ae47735b5e96e7dd1d1f39dd942306fd) Thanks [@emartinpalomas](https://github.com/emartinpalomas)! - Load encryption key from .env during schema validation

- Updated dependencies [[`ca14df8`](https://github.com/adobe/aio-commerce-sdk/commit/ca14df8d1b351e09cbd41c5315f7e34a2daa0394)]:
  - @adobe/aio-commerce-lib-app@0.1.0

## 0.9.1

### Patch Changes

- [#184](https://github.com/adobe/aio-commerce-sdk/pull/184) [`ee83466`](https://github.com/adobe/aio-commerce-sdk/commit/ee834662a3e1dae42864c4debcb8e43d1213858c) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Fixes a bug within the `init` script, where `import` was always used in the template of `extensibility.config.js` and it doesn't work on non-ESM projects.

## 0.9.0

### Minor Changes

- [#177](https://github.com/adobe/aio-commerce-sdk/pull/177) [`6ab0c02`](https://github.com/adobe/aio-commerce-sdk/commit/6ab0c02cc3710514cd0904ac24c7fcb00735c825) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - [BREAKING]: Renamed exported types for clarity:
  - `AcceptableConfigValue` → `BusinessConfigSchemaValue`
  - `ConfigSchemaField` → `BusinessConfigSchemaField`
  - `ConfigSchemaOption` → `BusinessConfigSchemaListOption`

  Added new exported types:
  - `BusinessConfig`
  - `BusinessConfigSchema`

### Patch Changes

- [#183](https://github.com/adobe/aio-commerce-sdk/pull/183) [`a848588`](https://github.com/adobe/aio-commerce-sdk/commit/a8485880c6460624774c659985c44aaf91feb2b9) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Rename schema object from `BusinessConfigSchema` to `SchemaBusinessConfig` to avoid confusion between the type and the schema object

- [#181](https://github.com/adobe/aio-commerce-sdk/pull/181) [`3bbc49e`](https://github.com/adobe/aio-commerce-sdk/commit/3bbc49e9fe1757cba9838417d8b7f3d0e9b38f63) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Remove `find-up` dependency

- Updated dependencies [[`a848588`](https://github.com/adobe/aio-commerce-sdk/commit/a8485880c6460624774c659985c44aaf91feb2b9), [`3bbc49e`](https://github.com/adobe/aio-commerce-sdk/commit/3bbc49e9fe1757cba9838417d8b7f3d0e9b38f63), [`3bbc49e`](https://github.com/adobe/aio-commerce-sdk/commit/3bbc49e9fe1757cba9838417d8b7f3d0e9b38f63), [`6ab0c02`](https://github.com/adobe/aio-commerce-sdk/commit/6ab0c02cc3710514cd0904ac24c7fcb00735c825)]:
  - @adobe/aio-commerce-lib-app@0.1.0

## 0.8.2

### Patch Changes

- [#173](https://github.com/adobe/aio-commerce-sdk/pull/173) [`6b16d0b`](https://github.com/adobe/aio-commerce-sdk/commit/6b16d0bd0d47b3f7207ca2bc8c7b54931221ca0c) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Temporarily remove unsupported field types: `password`, `boolean`, `number`, `date`.

- [#171](https://github.com/adobe/aio-commerce-sdk/pull/171) [`9e4ad33`](https://github.com/adobe/aio-commerce-sdk/commit/9e4ad3363508e89878292ac898c81690f52ba456) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Fix `exports` in `package.json` for proper resolution

- Updated dependencies [[`9e4ad33`](https://github.com/adobe/aio-commerce-sdk/commit/9e4ad3363508e89878292ac898c81690f52ba456)]:
  - @adobe/aio-commerce-lib-api@0.4.1

## 0.8.1

### Patch Changes

- [#167](https://github.com/adobe/aio-commerce-sdk/pull/167) [`2745786`](https://github.com/adobe/aio-commerce-sdk/commit/274578686e07261b68d912adfa4bae040a807c3a) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Fixes a bug with the `generate schema` command where it was not inferring the correct command based on the package manager.

- [#167](https://github.com/adobe/aio-commerce-sdk/pull/167) [`2745786`](https://github.com/adobe/aio-commerce-sdk/commit/274578686e07261b68d912adfa4bae040a807c3a) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Export the following types: `SelectorBy`, `SelectorByCode`, `SelectorByCodeAndLevel`, and `SelectorByScopeId`.

- Updated dependencies [[`2745786`](https://github.com/adobe/aio-commerce-sdk/commit/274578686e07261b68d912adfa4bae040a807c3a)]:
  - @adobe/aio-commerce-lib-api@0.4.0

## 0.8.0

### Minor Changes

- [#163](https://github.com/adobe/aio-commerce-sdk/pull/163) [`4a66b81`](https://github.com/adobe/aio-commerce-sdk/commit/4a66b810c106e5d00f3392c7c3fc142aa3aef2d5) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - [BREAKING] Refactor library to use tree-shakeable function-based API instead of class-based initialization pattern

  **Breaking Changes**

  **Removed `init()` function**

  The library no longer uses an initialization function. Instead, all functions are exported directly from the module.

  **Before:**

  ```typescript
  import { init } from "@adobe/aio-commerce-lib-config";

  const config = init();
  await config.getConfigSchema();
  ```

  **After:**

  ```typescript
  import * as libConfig from "@adobe/aio-commerce-lib-config";

  await libConfig.getConfigSchema();
  ```

  **Function signature changes**

  All functions now accept an optional `options` object as the last parameter for configuration options (`cacheTimeout`). Some examples:

  **`getScopeTree()`**

  **Before:**

  ```typescript
  await config.getScopeTree(remoteFetch?: boolean);
  ```

  **After:**

  ```typescript
  // For cached data (default)
  await libConfig.getScopeTree();

  // For fresh data from Commerce API
  await libConfig.getScopeTree({
    refreshData: true,
    commerceConfig: {/* Commerce client config */},
  });
  ```

  **`syncCommerceScopes()`**

  **Before:**

  ```typescript
  const config = init({ commerce: commerceConfig });
  await config.syncCommerceScopes();
  ```

  **After:**

  ```typescript
  await libConfig.syncCommerceScopes(commerceConfig, { cacheTimeout: 600 });
  ```

  **New `setGlobalLibConfigOptions()` function**

  You can now set global defaults for `cacheTimeout` that will be used by all functions:

  **Before:**

  ```typescript
  import { init } from "@adobe/aio-commerce-lib-config";

  const config = init({
    cacheTimeout: 3600,
  });
  ```

  **After:**

  ```typescript
  import { setGlobalLibConfigOptions } from "@adobe/aio-commerce-lib-config";

  // If not customized, the default cache timeout will be used (300 seconds)
  setGlobalLibConfigOptions({
    cacheTimeout: 3600,
  });
  ```

  **Migration Guide**
  1. Replace `import { init }` with `import * as libConfig` or use named imports
  2. Remove all `const config = init()` calls
  3. For `getScopeTree()` with `remoteFetch: true`, use the new `refreshData: true` pattern with `commerceConfig`
  4. For `syncCommerceScopes()`, pass `commerceConfig` directly as the first parameter

- [#163](https://github.com/adobe/aio-commerce-sdk/pull/163) [`4a66b81`](https://github.com/adobe/aio-commerce-sdk/commit/4a66b810c106e5d00f3392c7c3fc142aa3aef2d5) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - [BREAKING] Refactor API to use selector pattern and improve type safety

  **Breaking Changes**

  **Scope Selection API Refactoring**

  The configuration functions (`getConfiguration`, `getConfigurationByKey`, `setConfiguration`) now use a selector-based API instead of positional arguments with `...args`. This provides better type safety and clearer API usage.

  **Before:**

  ```typescript
  import * as libConfig from "@adobe/aio-commerce-lib-config";

  // Ambiguous - which argument is which?
  await libConfig.getConfiguration("scope-id");
  await libConfig.getConfiguration("website", "website");
  await libConfig.getConfiguration("website");
  ```

  **After:**

  ```typescript
  import {
    getConfiguration,
    byScopeId,
    byCodeAndLevel,
    byCode,
  } from "@adobe/aio-commerce-lib-config";

  // Clear and type-safe
  await getConfiguration(byScopeId("scope-id"));
  await getConfiguration(byCodeAndLevel("website", "website"));
  await getConfiguration(byCode("website"));
  ```

  **New Selector Helper Functions**

  Three new helper functions are exported to create selector objects:
  - `byScopeId(scopeId: string)` - Select a scope by its unique ID
  - `byCodeAndLevel(code: string, level: string)` - Select a scope by code and level
  - `byCode(code: string)` - Select a scope by code (uses default level)

  **Migration Guide**
  1. Replace positional arguments with selector helper functions:
     - `getConfiguration("scope-id")` → `getConfiguration(byScopeId("scope-id"))`
     - `getConfiguration("website", "website")` → `getConfiguration(byCodeAndLevel("website", "website"))`
     - `getConfiguration("website")` → `getConfiguration(byCode("website"))`

  **Documentation Improvements**
  - Added comprehensive JSDoc comments with examples for all public API functions
  - Added JSDoc comments for internal module functions with `@param` and `@throws` documentation
  - Improved type documentation with descriptions

### Patch Changes

- [#163](https://github.com/adobe/aio-commerce-sdk/pull/163) [`4a66b81`](https://github.com/adobe/aio-commerce-sdk/commit/4a66b810c106e5d00f3392c7c3fc142aa3aef2d5) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Fixes a bug where the validation of business configuration schemas always succeeded as it never was actually performing a validation.

- [#163](https://github.com/adobe/aio-commerce-sdk/pull/163) [`4a66b81`](https://github.com/adobe/aio-commerce-sdk/commit/4a66b810c106e5d00f3392c7c3fc142aa3aef2d5) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Fixes usages of the library binaries by using the package name only instead of the fully qualified org + package name. The latter was causing the binary to always be fetched from NPM, instead of using the locally installed one.

## 0.7.2

### Patch Changes

- [#158](https://github.com/adobe/aio-commerce-sdk/pull/158) [`a9a7785`](https://github.com/adobe/aio-commerce-sdk/commit/a9a7785cb410fc482c0417f75c001ae4ff112dac) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Remove Commerce inputs from `get-scope-tree` generated action. Fix formatting of generated `extensibility.config.js`. Fix unwanted changes when editing YAML files via the `init` script.

## 0.7.1

### Patch Changes

- [#155](https://github.com/adobe/aio-commerce-sdk/pull/155) [`6adc0b4`](https://github.com/adobe/aio-commerce-sdk/commit/6adc0b48112ef97abad86c5f62a12b8f41054fe9) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Fix minor linting issues reported by Biome in generated code

- Updated dependencies []:
  - @adobe/aio-commerce-lib-api@0.3.2

## 0.7.0

### Minor Changes

- [#143](https://github.com/adobe/aio-commerce-sdk/pull/143) [`f05b041`](https://github.com/adobe/aio-commerce-sdk/commit/f05b0413b06a4dea5579a1b16c293aaf8b64ffac) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Improved CLI scripts to handle projects written in both `CommonJS` and `ESM`. Support running the commands in directories different from the root.

- [#143](https://github.com/adobe/aio-commerce-sdk/pull/143) [`f05b041`](https://github.com/adobe/aio-commerce-sdk/commit/f05b0413b06a4dea5579a1b16c293aaf8b64ffac) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Add a new `init` script to easily bootstrap an App Builder application to be used with `@adobe/aio-commerce-lib-config`, automating all manual steps

- [#143](https://github.com/adobe/aio-commerce-sdk/pull/143) [`f05b041`](https://github.com/adobe/aio-commerce-sdk/commit/f05b0413b06a4dea5579a1b16c293aaf8b64ffac) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Add logging to all the generated runtime actions for debugging purposes

- [#143](https://github.com/adobe/aio-commerce-sdk/pull/143) [`f05b041`](https://github.com/adobe/aio-commerce-sdk/commit/f05b0413b06a4dea5579a1b16c293aaf8b64ffac) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Add new schema types for configuration values: `password`, `email`, `tel`, `number`, `boolean`, `url` and `date`

### Patch Changes

- [#143](https://github.com/adobe/aio-commerce-sdk/pull/143) [`f05b041`](https://github.com/adobe/aio-commerce-sdk/commit/f05b0413b06a4dea5579a1b16c293aaf8b64ffac) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Configuration values of type `list` now require a `selectionMode` to be defined an no longer default to `single`. This is required because the `default` value for both of them are different (one is a simple string, the other a string array) and we need to discriminate against the `selectionMode` for type-safety.

- [#143](https://github.com/adobe/aio-commerce-sdk/pull/143) [`f05b041`](https://github.com/adobe/aio-commerce-sdk/commit/f05b0413b06a4dea5579a1b16c293aaf8b64ffac) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Set `LOG_LEVEL` input as an environment variable

- [#143](https://github.com/adobe/aio-commerce-sdk/pull/143) [`f05b041`](https://github.com/adobe/aio-commerce-sdk/commit/f05b0413b06a4dea5579a1b16c293aaf8b64ffac) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - The `sync-commerce-scopes` now returns a 203 status code if the scope data comes from the cache, together with an `x-cache: hit` custom header. If there's an error in the request, a 500 status code is returned.

- [#143](https://github.com/adobe/aio-commerce-sdk/pull/143) [`f05b041`](https://github.com/adobe/aio-commerce-sdk/commit/f05b0413b06a4dea5579a1b16c293aaf8b64ffac) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - All the generated code now is placed insde the `src` directory.

- [#143](https://github.com/adobe/aio-commerce-sdk/pull/143) [`f05b041`](https://github.com/adobe/aio-commerce-sdk/commit/f05b0413b06a4dea5579a1b16c293aaf8b64ffac) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Remove all logging in CLI commands made via `@adobe/aio-lib-core-logging`. Instead use `process.stdout` and `process.stderr` for better readability of log messages.

- [#143](https://github.com/adobe/aio-commerce-sdk/pull/143) [`f05b041`](https://github.com/adobe/aio-commerce-sdk/commit/f05b0413b06a4dea5579a1b16c293aaf8b64ffac) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Fix missing `AIO_COMMERCE_AUTH_IMS_SCOPES` input variable required for SaaS authentication.

- [#139](https://github.com/adobe/aio-commerce-sdk/pull/139) [`ad1c3aa`](https://github.com/adobe/aio-commerce-sdk/commit/ad1c3aa00a7bfcdafb9ee94521657b84433ff35d) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Add `AcceptableConfigValue` to the library public API

- [#143](https://github.com/adobe/aio-commerce-sdk/pull/143) [`f05b041`](https://github.com/adobe/aio-commerce-sdk/commit/f05b0413b06a4dea5579a1b16c293aaf8b64ffac) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Modify `ext.config.yaml` generation to add some comments and use `flow` style for the `include` option.

- Updated dependencies [[`f05b041`](https://github.com/adobe/aio-commerce-sdk/commit/f05b0413b06a4dea5579a1b16c293aaf8b64ffac)]:
  - @adobe/aio-commerce-lib-core@0.5.1
  - @adobe/aio-commerce-lib-api@0.3.1

## 0.6.0

### Minor Changes

- [#137](https://github.com/adobe/aio-commerce-sdk/pull/137) [`3a33b41`](https://github.com/adobe/aio-commerce-sdk/commit/3a33b41253786534bb0ddb6635a7643e758497a0) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Remove hooks entrypoint and replace the `pre-app-build` hook with a simple CLI command.

## 0.5.1

### Patch Changes

- [#133](https://github.com/adobe/aio-commerce-sdk/pull/133) [`6d6cf9c`](https://github.com/adobe/aio-commerce-sdk/commit/6d6cf9c383dbcc0c9e47443d5ef5fadaf8adad72) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Use the `@adobe/aio-commerce-sdk` metapackage in the generated runtime actions

## 0.5.0

### Minor Changes

- [#130](https://github.com/adobe/aio-commerce-sdk/pull/130) [`07cf4f5`](https://github.com/adobe/aio-commerce-sdk/commit/07cf4f590bb0641f21ca58dd0d8e7dfa817aaf0c) Thanks [@aminakhyat](https://github.com/aminakhyat)! - Automatically generate configuration schema json file from `extensibility.config.js`

### Patch Changes

- [#132](https://github.com/adobe/aio-commerce-sdk/pull/132) [`e4f1e07`](https://github.com/adobe/aio-commerce-sdk/commit/e4f1e07fdb949e2f0a71bfbc9b94c10d114c00bc) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Search for the `ext.config.yaml` in a `commerce-configuration-1` folder instead of the workspace root. Use it as the home of the generated actions and the generated schema.

## 0.4.1

### Patch Changes

- [#128](https://github.com/adobe/aio-commerce-sdk/pull/128) [`8c6fd47`](https://github.com/adobe/aio-commerce-sdk/commit/8c6fd476761ae479d9afeb3b9829a628c93e564d) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Bundle patched version of `jiti` into the distribution files.

## 0.4.0

### Minor Changes

- [#125](https://github.com/adobe/aio-commerce-sdk/pull/125) [`94befad`](https://github.com/adobe/aio-commerce-sdk/commit/94befadca96f695869c7bf2c692c14d4b8484917) Thanks [@emartinpalomas](https://github.com/emartinpalomas)! - Add optional selectionMode field to list schema type supporting single and multiple selection modes

- [#127](https://github.com/adobe/aio-commerce-sdk/pull/127) [`e62803c`](https://github.com/adobe/aio-commerce-sdk/commit/e62803cef5721519d0c975cfb1546ff05d0cb703) Thanks [@aminakhyat](https://github.com/aminakhyat)! - Move business config schema location from `init-files/configuration-schema.json` to `extensibility.config.js`

## 0.3.1

### Patch Changes

- [#123](https://github.com/adobe/aio-commerce-sdk/pull/123) [`3866e55`](https://github.com/adobe/aio-commerce-sdk/commit/3866e5548c9aa17f8f80b0aa85d75bfeaeea2f20) Thanks [@aminakhyat](https://github.com/aminakhyat)! - Fix path for action templates

## 0.3.0

### Minor Changes

- [#105](https://github.com/adobe/aio-commerce-sdk/pull/105) [`e974b8a`](https://github.com/adobe/aio-commerce-sdk/commit/e974b8aa31fdd5dbb3a80125222dde49333e61c3) Thanks [@aminakhyat](https://github.com/apps/renovate)! - Update `@adobe/aio-lib-state` dependency to v5 for improved storage backend

- [#119](https://github.com/adobe/aio-commerce-sdk/pull/119) [`e5ad0f5`](https://github.com/adobe/aio-commerce-sdk/commit/e5ad0f514dd79cccaefa55f331c69e6768d628b9) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Enhance the library with the new resolver helpers of `@adobe/aio-commerce-lib-api` and the response helpers of `@adobe/aio-commerce-lib-core` to remove unnecessary logic. The library no longer exports `buildCommerceHttpClient`, `CommerceValidationError`, `createErrorResponse` and `createSuccessResponse`

- [#112](https://github.com/adobe/aio-commerce-sdk/pull/112) [`b41a47b`](https://github.com/adobe/aio-commerce-sdk/commit/b41a47bfb7b09294c8ce3d607cd5a95553ad5ec8) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Remove unnecessary symbols from public API entrypoint, leaving only those that are actually needed

### Patch Changes

- [#113](https://github.com/adobe/aio-commerce-sdk/pull/113) [`5fc2c17`](https://github.com/adobe/aio-commerce-sdk/commit/5fc2c17b646d62a8f773da42109d08404cdaf2aa) Thanks [@aminakhyat](https://github.com/aminakhyat)! - Support optional `description` field in configuration schema validation

- Updated dependencies [[`9079402`](https://github.com/adobe/aio-commerce-sdk/commit/90794023b30ba749e2a1e8278584e4804ad45e1e), [`176bd0f`](https://github.com/adobe/aio-commerce-sdk/commit/176bd0f793de8dbd11b1704a82dd722158f48e81), [`176bd0f`](https://github.com/adobe/aio-commerce-sdk/commit/176bd0f793de8dbd11b1704a82dd722158f48e81), [`9079402`](https://github.com/adobe/aio-commerce-sdk/commit/90794023b30ba749e2a1e8278584e4804ad45e1e), [`493da95`](https://github.com/adobe/aio-commerce-sdk/commit/493da9595c06de304ecddbbc8295db124cb6fcba)]:
  - @adobe/aio-commerce-lib-api@0.3.0
  - @adobe/aio-commerce-lib-core@0.5.0

## 0.2.0

### Minor Changes

- [#108](https://github.com/adobe/aio-commerce-sdk/pull/108) [`1219b03`](https://github.com/adobe/aio-commerce-sdk/commit/1219b03de6067984365f69499a152c61a4190a2d) Thanks [@aminakhyat](https://github.com/aminakhyat)! - Include actions' templates in npm package

- [#111](https://github.com/adobe/aio-commerce-sdk/pull/111) [`0a19ce6`](https://github.com/adobe/aio-commerce-sdk/commit/0a19ce63adbedf5fcd1a5b8a6b58885c8f799c78) Thanks [@aminakhyat](https://github.com/aminakhyat)! - Fix action templates code

## 0.1.0

### Minor Changes

- [#100](https://github.com/adobe/aio-commerce-sdk/pull/100) [`33a68dd`](https://github.com/adobe/aio-commerce-sdk/commit/33a68dd1495e14d9036dd8b2159c4644505494c7) Thanks [@aminakhyat](https://github.com/aminakhyat)! - Create business config library

### Patch Changes

- Updated dependencies []:
  - @adobe/aio-commerce-lib-api@0.2.1
