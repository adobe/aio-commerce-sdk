# @adobe/aio-commerce-sdk

## 2.1.1

### Patch Changes

- Updated dependencies [[`5763fae`](https://github.com/adobe/aio-commerce-sdk/commit/5763faeac0546809a4e468d23d2dab320a75d1ca)]:
  - @adobe/aio-commerce-lib-core@1.4.1
  - @adobe/aio-commerce-lib-admin-ui@1.3.1
  - @adobe/aio-commerce-lib-api@1.5.1
  - @adobe/aio-commerce-lib-auth@1.3.1
  - @adobe/aio-commerce-lib-events@1.6.1
  - @adobe/aio-commerce-lib-webhooks@1.3.1

## 2.1.0

### Minor Changes

- [#776](https://github.com/adobe/aio-commerce-sdk/pull/776) [`32988bb`](https://github.com/adobe/aio-commerce-sdk/commit/32988bbda397d9a34f788aee721f4dca9abc362a) Thanks [@aminakhyat](https://github.com/aminakhyat)! - Add the `admin-ui/credit-memo-view-buttons` entrypoint, re-exporting the credit memo view button helpers.

- [#802](https://github.com/adobe/aio-commerce-sdk/pull/802) [`a03c546`](https://github.com/adobe/aio-commerce-sdk/commit/a03c546f8b6a54c8c1aa1352d89b6a0efef00d9e) Thanks [@aminakhyat](https://github.com/aminakhyat)! - Add the `admin-ui/rma-view-buttons` entrypoint, re-exporting the return (RMA) view button helpers.

- [#732](https://github.com/adobe/aio-commerce-sdk/pull/732) [`f124cf4`](https://github.com/adobe/aio-commerce-sdk/commit/f124cf49208d930ca0f151e948a7597317365697) Thanks [@asalloum5](https://github.com/asalloum5)! - Expose invoice view-button helpers from `@adobe/aio-commerce-lib-admin-ui` through `admin-ui/invoice-view-buttons` and the invoice context hook through `admin-ui/web`.

- [#770](https://github.com/adobe/aio-commerce-sdk/pull/770) [`9b6e61c`](https://github.com/adobe/aio-commerce-sdk/commit/9b6e61ceed9c45ae415c37b401272f09d4c75759) Thanks [@obarcelonap](https://github.com/obarcelonap)! - Add support for Node.js 26.

### Patch Changes

- Updated dependencies [[`32988bb`](https://github.com/adobe/aio-commerce-sdk/commit/32988bbda397d9a34f788aee721f4dca9abc362a), [`a03c546`](https://github.com/adobe/aio-commerce-sdk/commit/a03c546f8b6a54c8c1aa1352d89b6a0efef00d9e), [`f124cf4`](https://github.com/adobe/aio-commerce-sdk/commit/f124cf49208d930ca0f151e948a7597317365697), [`ca065be`](https://github.com/adobe/aio-commerce-sdk/commit/ca065bec387cf90ce21309420851bef408ca194e), [`9b6e61c`](https://github.com/adobe/aio-commerce-sdk/commit/9b6e61ceed9c45ae415c37b401272f09d4c75759), [`32988bb`](https://github.com/adobe/aio-commerce-sdk/commit/32988bbda397d9a34f788aee721f4dca9abc362a)]:
  - @adobe/aio-commerce-lib-admin-ui@1.3.0
  - @adobe/aio-commerce-lib-api@1.5.0
  - @adobe/aio-commerce-lib-auth@1.3.0
  - @adobe/aio-commerce-lib-core@1.4.0
  - @adobe/aio-commerce-lib-events@1.6.0
  - @adobe/aio-commerce-lib-webhooks@1.3.0

## 2.0.1

### Patch Changes

- [#728](https://github.com/adobe/aio-commerce-sdk/pull/728) [`395eb22`](https://github.com/adobe/aio-commerce-sdk/commit/395eb22da7646944d5e5f02e1517dc23cc3ebfe6) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Remove unused dependencies.
- Updated dependencies [[`264539a`](https://github.com/adobe/aio-commerce-sdk/commit/264539a13371b11b637eb01fd1c0aa185f4349cc), [`d78221e`](https://github.com/adobe/aio-commerce-sdk/commit/d78221e01894d2209b7864aca6a5fbfab93c7192), [`f513024`](https://github.com/adobe/aio-commerce-sdk/commit/f5130248fb5033cb019ad561358a9d436be7c0f7), [`194db8d`](https://github.com/adobe/aio-commerce-sdk/commit/194db8d382edf49f7976ea9aeffad54acb8e3da1), [`53f1f8b`](https://github.com/adobe/aio-commerce-sdk/commit/53f1f8be4428862015294f1edc2816972e501a9e), [`395eb22`](https://github.com/adobe/aio-commerce-sdk/commit/395eb22da7646944d5e5f02e1517dc23cc3ebfe6), [`9145e82`](https://github.com/adobe/aio-commerce-sdk/commit/9145e822b17b99465bfee649fae69d61c11bc0ab)]:
  - @adobe/aio-commerce-lib-admin-ui@1.2.0
  - @adobe/aio-commerce-lib-api@1.4.1
  - @adobe/aio-commerce-lib-events@1.5.0
  - @adobe/aio-commerce-lib-auth@1.2.0
  - @adobe/aio-commerce-lib-core@1.3.0
  - @adobe/aio-commerce-lib-webhooks@1.2.3

## 2.0.0

### Major Changes

- [#637](https://github.com/adobe/aio-commerce-sdk/pull/637) [`9d9888f`](https://github.com/adobe/aio-commerce-sdk/commit/9d9888f95b2cf54d76e33ab75a4599d906f438c4) Thanks [@mariam21arauj](https://github.com/mariam21arauj)! - Picks up the removal of the deprecated `PUT /config` action endpoint from `@adobe/aio-commerce-lib-app`. Use `PATCH /config` instead, which supports partial updates and unset semantics.

### Patch Changes

- Updated dependencies [[`f012ae0`](https://github.com/adobe/aio-commerce-sdk/commit/f012ae0d8eaac5cac314a62de3902fca842bd936), [`c04983d`](https://github.com/adobe/aio-commerce-sdk/commit/c04983dfe04926094ab810c070598d5609004a61), [`e0852d1`](https://github.com/adobe/aio-commerce-sdk/commit/e0852d11e1b4f7c23a0c0dfd1d41acf984aeba7a), [`c04983d`](https://github.com/adobe/aio-commerce-sdk/commit/c04983dfe04926094ab810c070598d5609004a61), [`1837df1`](https://github.com/adobe/aio-commerce-sdk/commit/1837df107bd2b8d2211f77438a07b6e7ee0af03e)]:
  - @adobe/aio-commerce-lib-admin-ui@1.1.0
  - @adobe/aio-commerce-lib-events@1.4.0
  - @adobe/aio-commerce-lib-api@1.4.0
  - @adobe/aio-commerce-lib-webhooks@1.2.2

## 1.4.2

### Patch Changes

- Updated dependencies [[`71bf666`](https://github.com/adobe/aio-commerce-sdk/commit/71bf66656ef1fc6dd272a0821e8b00aab5dc197e), [`71bf666`](https://github.com/adobe/aio-commerce-sdk/commit/71bf66656ef1fc6dd272a0821e8b00aab5dc197e)]:
  - @adobe/aio-commerce-lib-admin-ui@1.0.1
  - @adobe/aio-commerce-lib-auth@1.1.3
  - @adobe/aio-commerce-lib-api@1.3.1
  - @adobe/aio-commerce-lib-events@1.3.1
  - @adobe/aio-commerce-lib-webhooks@1.2.1

## 1.4.1

### Patch Changes

- [#599](https://github.com/adobe/aio-commerce-sdk/pull/599) [`ac6c13b`](https://github.com/adobe/aio-commerce-sdk/commit/ac6c13b4124677820f8946c92e4cd63ab228eeae) Thanks [@obarcelonap](https://github.com/obarcelonap)! - Picks up the `@adobe/aio-commerce-lib-admin-ui` 1.0.0 release and the `@adobe/aio-commerce-lib-app` update stabilizing the `adminUi` config schema.

- Updated dependencies [[`ac6c13b`](https://github.com/adobe/aio-commerce-sdk/commit/ac6c13b4124677820f8946c92e4cd63ab228eeae)]:
  - @adobe/aio-commerce-lib-admin-ui@1.0.0

## 1.4.0

### Minor Changes

- [#510](https://github.com/adobe/aio-commerce-sdk/pull/510) [`ce7768e`](https://github.com/adobe/aio-commerce-sdk/commit/ce7768e0ddc6ca35ad6ccec60f584c8bb5a743f0) Thanks [@oshmyheliuk](https://github.com/oshmyheliuk)! - The shared Commerce environment schema (`COMMERCE_ENVS`, `CommerceEnv`, `CommerceEnvSchema`, `CommerceEnvArraySchema`) is now re-exported from `@adobe/aio-commerce-sdk/core/commerce`.

- [#508](https://github.com/adobe/aio-commerce-sdk/pull/508) [`c36f825`](https://github.com/adobe/aio-commerce-sdk/commit/c36f825aff7329fc2831d8aaca032d17bbee373a) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Re-export the `grid-columns` entrypoint from `@adobe/aio-commerce-lib-admin-ui` under `@adobe/aio-commerce-sdk/admin-ui/grid-columns`.

- [#492](https://github.com/adobe/aio-commerce-sdk/pull/492) [`ce63b2b`](https://github.com/adobe/aio-commerce-sdk/commit/ce63b2b46f7ef1f2f68780b13e52d1c13fd5fe6e) Thanks [@jcuerdo](https://github.com/jcuerdo)! - Re-export the `mass-actions` entrypoint from `@adobe/aio-commerce-lib-admin-ui` under `@adobe/aio-commerce-sdk/admin-ui/mass-actions`.

- [#508](https://github.com/adobe/aio-commerce-sdk/pull/508) [`c36f825`](https://github.com/adobe/aio-commerce-sdk/commit/c36f825aff7329fc2831d8aaca032d17bbee373a) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Re-export the `menu` entrypoint from `@adobe/aio-commerce-lib-admin-ui` under `@adobe/aio-commerce-sdk/admin-ui/menu`.

- [#542](https://github.com/adobe/aio-commerce-sdk/pull/542) [`c15b50f`](https://github.com/adobe/aio-commerce-sdk/commit/c15b50f667e6d1288270dbd4192c150db0ff0914) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Re-export Admin UI iframe helpers from the SDK package.

- [#512](https://github.com/adobe/aio-commerce-sdk/pull/512) [`b259e61`](https://github.com/adobe/aio-commerce-sdk/commit/b259e61c05bcb7a025486d1515ce644fb6f4265b) Thanks [@jcuerdo](https://github.com/jcuerdo)! - Remove `commerce/backend-ui/1` support and the `adminUiSdk` config key. Migrate to `adminUi` and `commerce/backend-ui/2`.

  **Migration:** Replace `adminUiSdk` in your `app.commerce.config.*` with the `adminUi` config key. See the updated `usage.md` for the new shape. The generated `src/commerce-backend-ui-1/` directory and its `pre-app-build` hook can be removed from your project.

- [#516](https://github.com/adobe/aio-commerce-sdk/pull/516) [`bdcced9`](https://github.com/adobe/aio-commerce-sdk/commit/bdcced9297ae5e1b87ce86490a2b6fad76b2e341) Thanks [@obarcelonap](https://github.com/obarcelonap)! - Re-export `order-view-buttons` from the `admin-ui/order-view-buttons` entrypoint.

### Patch Changes

- Updated dependencies [[`0bb7d15`](https://github.com/adobe/aio-commerce-sdk/commit/0bb7d150961f631116b1ac421124960b5b857896), [`4396a64`](https://github.com/adobe/aio-commerce-sdk/commit/4396a647ad22dba063cdf03a16e04aef9387212f), [`c15b50f`](https://github.com/adobe/aio-commerce-sdk/commit/c15b50f667e6d1288270dbd4192c150db0ff0914), [`c36f825`](https://github.com/adobe/aio-commerce-sdk/commit/c36f825aff7329fc2831d8aaca032d17bbee373a), [`bdcced9`](https://github.com/adobe/aio-commerce-sdk/commit/bdcced9297ae5e1b87ce86490a2b6fad76b2e341), [`19400fb`](https://github.com/adobe/aio-commerce-sdk/commit/19400fbdfc03c5bbfc30f995a2acdd4272c5e032), [`e85bec4`](https://github.com/adobe/aio-commerce-sdk/commit/e85bec40f1eaa91dd6bb7bc6954b2ecfc3ea4029), [`a66f389`](https://github.com/adobe/aio-commerce-sdk/commit/a66f3892622584d27cd6b5d2fc633e15bf9942a8), [`ce7768e`](https://github.com/adobe/aio-commerce-sdk/commit/ce7768e0ddc6ca35ad6ccec60f584c8bb5a743f0), [`4396a64`](https://github.com/adobe/aio-commerce-sdk/commit/4396a647ad22dba063cdf03a16e04aef9387212f), [`e85bec4`](https://github.com/adobe/aio-commerce-sdk/commit/e85bec40f1eaa91dd6bb7bc6954b2ecfc3ea4029), [`413da36`](https://github.com/adobe/aio-commerce-sdk/commit/413da36dcd83e5a41c194f5af50611097659e725), [`a5b6d61`](https://github.com/adobe/aio-commerce-sdk/commit/a5b6d6138d5f048426ef655c4dc37f470aa74e2b), [`413da36`](https://github.com/adobe/aio-commerce-sdk/commit/413da36dcd83e5a41c194f5af50611097659e725), [`ca2c4fe`](https://github.com/adobe/aio-commerce-sdk/commit/ca2c4febcdfbe52b933775f08e9a53765fc306ab), [`ce63b2b`](https://github.com/adobe/aio-commerce-sdk/commit/ce63b2b46f7ef1f2f68780b13e52d1c13fd5fe6e), [`19400fb`](https://github.com/adobe/aio-commerce-sdk/commit/19400fbdfc03c5bbfc30f995a2acdd4272c5e032)]:
  - @adobe/aio-commerce-lib-admin-ui@0.2.0
  - @adobe/aio-commerce-lib-core@1.2.0
  - @adobe/aio-commerce-lib-events@1.3.0
  - @adobe/aio-commerce-lib-api@1.3.0
  - @adobe/aio-commerce-lib-auth@1.1.2
  - @adobe/aio-commerce-lib-webhooks@1.2.0

## 1.3.0

### Minor Changes

- [#489](https://github.com/adobe/aio-commerce-sdk/pull/489) [`d227e47`](https://github.com/adobe/aio-commerce-sdk/commit/d227e475ec0b513ca06e4e7950497b2a20ee4674) Thanks [@oshmyheliuk](https://github.com/oshmyheliuk)! - Add Admin UI SDK API exports via `@adobe/aio-commerce-sdk/admin-ui/api`.

### Patch Changes

- Updated dependencies [[`f6aec01`](https://github.com/adobe/aio-commerce-sdk/commit/f6aec01a22ed185fe130170751353fae881c0f2d), [`d227e47`](https://github.com/adobe/aio-commerce-sdk/commit/d227e475ec0b513ca06e4e7950497b2a20ee4674)]:
  - @adobe/aio-commerce-lib-webhooks@1.1.2
  - @adobe/aio-commerce-lib-admin-ui@0.1.0

## 1.2.1

### Patch Changes

- Updated dependencies [[`ec2d426`](https://github.com/adobe/aio-commerce-sdk/commit/ec2d4262166bde68a434025667f38609313ad712)]:
  - @adobe/aio-commerce-lib-api@1.2.1
  - @adobe/aio-commerce-lib-core@1.1.1
  - @adobe/aio-commerce-lib-events@1.2.1
  - @adobe/aio-commerce-lib-webhooks@1.1.1
  - @adobe/aio-commerce-lib-auth@1.1.1

## 1.2.0

### Minor Changes

- [#345](https://github.com/adobe/aio-commerce-sdk/pull/345) [`38adb09`](https://github.com/adobe/aio-commerce-sdk/commit/38adb09e1e2bd1b8fa764ecc2e0d21ecc0071ca7) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Drop Node 20 support (EOL April 2026).

### Patch Changes

- Updated dependencies [[`38adb09`](https://github.com/adobe/aio-commerce-sdk/commit/38adb09e1e2bd1b8fa764ecc2e0d21ecc0071ca7)]:
  - @adobe/aio-commerce-lib-api@1.2.0
  - @adobe/aio-commerce-lib-auth@1.1.0
  - @adobe/aio-commerce-lib-core@1.1.0
  - @adobe/aio-commerce-lib-events@1.2.0
  - @adobe/aio-commerce-lib-webhooks@1.1.0

## 1.1.2

### Patch Changes

- Updated dependencies [[`aa2ac1a`](https://github.com/adobe/aio-commerce-sdk/commit/aa2ac1a33df543c7f62675f1c920722969fc0a30), [`775860b`](https://github.com/adobe/aio-commerce-sdk/commit/775860bdf654b2fedeffeaa328a110dfc10daa85), [`aeb0411`](https://github.com/adobe/aio-commerce-sdk/commit/aeb0411521c0cd8bc9e878beb160eeb92e98d090), [`3207ff2`](https://github.com/adobe/aio-commerce-sdk/commit/3207ff247b06c4889795d50f82e219eec70d6b16)]:
  - @adobe/aio-commerce-lib-webhooks@1.0.0
  - @adobe/aio-commerce-lib-auth@1.0.2
  - @adobe/aio-commerce-lib-api@1.1.0
  - @adobe/aio-commerce-lib-events@1.1.1

## 1.1.1

### Patch Changes

- Updated dependencies [[`d8b0fa9`](https://github.com/adobe/aio-commerce-sdk/commit/d8b0fa9e3370b7abd0fb71b42d0078c375f63fb3)]:
  - @adobe/aio-commerce-lib-events@1.1.0

## 1.1.0

### Minor Changes

- [#355](https://github.com/adobe/aio-commerce-sdk/pull/355) [`b9b45f2`](https://github.com/adobe/aio-commerce-sdk/commit/b9b45f2a7220ef796331a457b22b0c736f3881b9) Thanks [@obarcelonap](https://github.com/obarcelonap)! - Added webhooks library re-exports to the SDK package. Users can now import webhooks functionality via `@adobe/aio-commerce-sdk/webhooks/api` and `@adobe/aio-commerce-sdk/webhooks/responses`.

### Patch Changes

- Updated dependencies [[`660cf05`](https://github.com/adobe/aio-commerce-sdk/commit/660cf058d2439de82b3e22376c3d494b2a83045f), [`cb9c11d`](https://github.com/adobe/aio-commerce-sdk/commit/cb9c11dfd243d3034763374fe5416645015b46a9), [`4883afa`](https://github.com/adobe/aio-commerce-sdk/commit/4883afaec90451cd7daf280f0def83ea45a3c87c)]:
  - @adobe/aio-commerce-lib-webhooks@0.1.0
  - @adobe/aio-commerce-lib-auth@1.0.1
  - @adobe/aio-commerce-lib-api@1.0.1
  - @adobe/aio-commerce-lib-events@1.0.1

## 1.0.0

### Major Changes

- [#294](https://github.com/adobe/aio-commerce-sdk/pull/294) [`6d5b16a`](https://github.com/adobe/aio-commerce-sdk/commit/6d5b16a7659ab0d83b251921ac478ff7faf0d4e5) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - General Availability (GA) release of the Adobe Commerce SDK and all libraries.

### Patch Changes

- [#267](https://github.com/adobe/aio-commerce-sdk/pull/267) [`8642288`](https://github.com/adobe/aio-commerce-sdk/commit/8642288be4efd44b375d47e7cb75adb038c08334) Thanks [@jnatherley](https://github.com/jnatherley)! - Implements a rolldown plugin to correctly externalize transitive dependencies of private packages during build, but keep the source code of those same packages bundled.

- Updated dependencies [[`d599ba8`](https://github.com/adobe/aio-commerce-sdk/commit/d599ba8ae30d3139d4ba19d0c63eaf716603f25f), [`8642288`](https://github.com/adobe/aio-commerce-sdk/commit/8642288be4efd44b375d47e7cb75adb038c08334), [`6d5b16a`](https://github.com/adobe/aio-commerce-sdk/commit/6d5b16a7659ab0d83b251921ac478ff7faf0d4e5), [`a502120`](https://github.com/adobe/aio-commerce-sdk/commit/a502120d8c16fdc1ed4afc579c5cfd79ec56c8e0), [`6d5b16a`](https://github.com/adobe/aio-commerce-sdk/commit/6d5b16a7659ab0d83b251921ac478ff7faf0d4e5), [`fc16aae`](https://github.com/adobe/aio-commerce-sdk/commit/fc16aaec9b459b58e368379bc3127c3e0d698c6a)]:
  - @adobe/aio-commerce-lib-events@1.0.0
  - @adobe/aio-commerce-lib-auth@1.0.0
  - @adobe/aio-commerce-lib-core@1.0.0
  - @adobe/aio-commerce-lib-api@1.0.0

## 0.7.3

### Patch Changes

- Updated dependencies [[`4a9a407`](https://github.com/adobe/aio-commerce-sdk/commit/4a9a407e8141687e7507ba1f4bc85bfb3e4a144e), [`2707605`](https://github.com/adobe/aio-commerce-sdk/commit/2707605b914b7aab3f7700f845bc8e27f48958ca), [`50c5538`](https://github.com/adobe/aio-commerce-sdk/commit/50c553809c7c699026d4952487295f5c25b7d1f0), [`f6663ff`](https://github.com/adobe/aio-commerce-sdk/commit/f6663ffd2a508ac0128ef8fc573ed1c10427a836), [`9566d2b`](https://github.com/adobe/aio-commerce-sdk/commit/9566d2b7c19c583e090be87c297384d1a49449b5), [`b3b41f5`](https://github.com/adobe/aio-commerce-sdk/commit/b3b41f576cf0341bbb4a19bb534bfe35fb562aad), [`b3b41f5`](https://github.com/adobe/aio-commerce-sdk/commit/b3b41f576cf0341bbb4a19bb534bfe35fb562aad), [`b7fb4da`](https://github.com/adobe/aio-commerce-sdk/commit/b7fb4da5b8a9f468d4c33a25194dcc0a6e4d16a1)]:
  - @adobe/aio-commerce-lib-events@0.6.0
  - @adobe/aio-commerce-lib-core@0.6.1
  - @adobe/aio-commerce-lib-auth@0.8.1
  - @adobe/aio-commerce-lib-api@0.6.1

## 0.7.2

### Patch Changes

- Updated dependencies [[`0d17bcc`](https://github.com/adobe/aio-commerce-sdk/commit/0d17bcc22c3c556c95975dd3df5969b74e765e67)]:
  - @adobe/aio-commerce-lib-events@0.5.1

## 0.7.1

### Patch Changes

- [#229](https://github.com/adobe/aio-commerce-sdk/pull/229) [`766c369`](https://github.com/adobe/aio-commerce-sdk/commit/766c369bf2268e122541fc3df42297d4d7b56f2c) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Fix no external dependencies missing

- Updated dependencies [[`43cd7d1`](https://github.com/adobe/aio-commerce-sdk/commit/43cd7d16ae676e59ee501ccbe89a38c20d777740), [`43cd7d1`](https://github.com/adobe/aio-commerce-sdk/commit/43cd7d16ae676e59ee501ccbe89a38c20d777740), [`6063a97`](https://github.com/adobe/aio-commerce-sdk/commit/6063a97299c9b44f663314420b59cee7998b2f89)]:
  - @adobe/aio-commerce-lib-events@0.5.0
  - @adobe/aio-commerce-lib-api@0.6.0
  - @adobe/aio-commerce-lib-auth@0.8.0

## 0.7.0

### Minor Changes

- [#144](https://github.com/adobe/aio-commerce-sdk/pull/144) [`f2b6f34`](https://github.com/adobe/aio-commerce-sdk/commit/f2b6f34709a5adcca93b852b5855cb6b1c852312) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Add the new `headers` entrypoint for `core` utilities.

### Patch Changes

- Updated dependencies [[`f2b6f34`](https://github.com/adobe/aio-commerce-sdk/commit/f2b6f34709a5adcca93b852b5855cb6b1c852312), [`ac46985`](https://github.com/adobe/aio-commerce-sdk/commit/ac46985186961c65eddc6be3200dbe1e00369055), [`ed5d4ac`](https://github.com/adobe/aio-commerce-sdk/commit/ed5d4ac86b6fd62129715de7a94c511dd54985e4), [`f2b6f34`](https://github.com/adobe/aio-commerce-sdk/commit/f2b6f34709a5adcca93b852b5855cb6b1c852312), [`ac46985`](https://github.com/adobe/aio-commerce-sdk/commit/ac46985186961c65eddc6be3200dbe1e00369055), [`5373ab9`](https://github.com/adobe/aio-commerce-sdk/commit/5373ab9d151ca420df3052d33d163d66af02fe71), [`ac46985`](https://github.com/adobe/aio-commerce-sdk/commit/ac46985186961c65eddc6be3200dbe1e00369055)]:
  - @adobe/aio-commerce-lib-core@0.6.0
  - @adobe/aio-commerce-lib-api@0.5.0
  - @adobe/aio-commerce-lib-events@0.4.0
  - @adobe/aio-commerce-lib-auth@0.7.0

## 0.6.4

### Patch Changes

- [#171](https://github.com/adobe/aio-commerce-sdk/pull/171) [`9e4ad33`](https://github.com/adobe/aio-commerce-sdk/commit/9e4ad3363508e89878292ac898c81690f52ba456) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Fix `exports` in `package.json` for proper resolution

- Updated dependencies [[`9e4ad33`](https://github.com/adobe/aio-commerce-sdk/commit/9e4ad3363508e89878292ac898c81690f52ba456)]:
  - @adobe/aio-commerce-lib-events@0.3.6
  - @adobe/aio-commerce-lib-api@0.4.1

## 0.6.3

### Patch Changes

- [#167](https://github.com/adobe/aio-commerce-sdk/pull/167) [`2745786`](https://github.com/adobe/aio-commerce-sdk/commit/274578686e07261b68d912adfa4bae040a807c3a) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Fixes the usages of the `utils` entrypoint of `lib-api`

- Updated dependencies [[`2745786`](https://github.com/adobe/aio-commerce-sdk/commit/274578686e07261b68d912adfa4bae040a807c3a), [`2745786`](https://github.com/adobe/aio-commerce-sdk/commit/274578686e07261b68d912adfa4bae040a807c3a)]:
  - @adobe/aio-commerce-lib-events@0.3.5
  - @adobe/aio-commerce-lib-api@0.4.0

## 0.6.2

### Patch Changes

- Updated dependencies [[`3c88b74`](https://github.com/adobe/aio-commerce-sdk/commit/3c88b74ccfea0df06514b696ce8797c95e1acc4f)]:
  - @adobe/aio-commerce-lib-auth@0.6.2
  - @adobe/aio-commerce-lib-api@0.3.2
  - @adobe/aio-commerce-lib-events@0.3.4

## 0.6.1

### Patch Changes

- Updated dependencies [[`f05b041`](https://github.com/adobe/aio-commerce-sdk/commit/f05b0413b06a4dea5579a1b16c293aaf8b64ffac), [`f05b041`](https://github.com/adobe/aio-commerce-sdk/commit/f05b0413b06a4dea5579a1b16c293aaf8b64ffac), [`f05b041`](https://github.com/adobe/aio-commerce-sdk/commit/f05b0413b06a4dea5579a1b16c293aaf8b64ffac)]:
  - @adobe/aio-commerce-lib-core@0.5.1
  - @adobe/aio-commerce-lib-auth@0.6.1
  - @adobe/aio-commerce-lib-api@0.3.1
  - @adobe/aio-commerce-lib-events@0.3.3

## 0.6.0

### Minor Changes

- [#122](https://github.com/adobe/aio-commerce-sdk/pull/122) [`493da95`](https://github.com/adobe/aio-commerce-sdk/commit/493da9595c06de304ecddbbc8295db124cb6fcba) Thanks [@obarcelonap](https://github.com/obarcelonap)! - Re-export parameter validation utilities and response builder utilities from `@adobe/aio-commerce-lib-core` as `@adobe/aio-commerce-sdk/core/params` and `@adobe/aio-commerce-sdk/core/responses`.

- [#115](https://github.com/adobe/aio-commerce-sdk/pull/115) [`9fe22f3`](https://github.com/adobe/aio-commerce-sdk/commit/9fe22f3cf08f70f18573e3fe29b006ce2460b229) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Fix `exports` paths in `package.json` of `@adobe/aio-commerce-sdk` for `@adobe/aio-commerce-lib-api` and `@adobe/aio-commerce-lib-events`

### Patch Changes

- Updated dependencies [[`9079402`](https://github.com/adobe/aio-commerce-sdk/commit/90794023b30ba749e2a1e8278584e4804ad45e1e), [`176bd0f`](https://github.com/adobe/aio-commerce-sdk/commit/176bd0f793de8dbd11b1704a82dd722158f48e81), [`176bd0f`](https://github.com/adobe/aio-commerce-sdk/commit/176bd0f793de8dbd11b1704a82dd722158f48e81), [`9079402`](https://github.com/adobe/aio-commerce-sdk/commit/90794023b30ba749e2a1e8278584e4804ad45e1e), [`9079402`](https://github.com/adobe/aio-commerce-sdk/commit/90794023b30ba749e2a1e8278584e4804ad45e1e), [`fd6a1b5`](https://github.com/adobe/aio-commerce-sdk/commit/fd6a1b531aaea399fea875c8e1e03002790cb1f4), [`493da95`](https://github.com/adobe/aio-commerce-sdk/commit/493da9595c06de304ecddbbc8295db124cb6fcba)]:
  - @adobe/aio-commerce-lib-api@0.3.0
  - @adobe/aio-commerce-lib-core@0.5.0
  - @adobe/aio-commerce-lib-auth@0.6.0
  - @adobe/aio-commerce-lib-events@0.3.2

## 0.5.0

### Minor Changes

- [#101](https://github.com/adobe/aio-commerce-sdk/pull/101) [`82147b3`](https://github.com/adobe/aio-commerce-sdk/commit/82147b388e1b182e062c287a94209661053fe1f9) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Re-export `@adobe/aio-lib-commerce-api`. Add new `api`, `api/ky` and `api/utils` entrypoints that mimic the structure of the library.

### Patch Changes

- [#101](https://github.com/adobe/aio-commerce-sdk/pull/101) [`82147b3`](https://github.com/adobe/aio-commerce-sdk/commit/82147b388e1b182e062c287a94209661053fe1f9) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Re-export `@adobe/aio-commerce-lib-events`. Add new `events/commerce` and `events/io-events` entrypoints that mimic the structure of the library.

- Updated dependencies [[`abd5012`](https://github.com/adobe/aio-commerce-sdk/commit/abd5012e5680f97abd150de6036b2225c7dc0277), [`abd5012`](https://github.com/adobe/aio-commerce-sdk/commit/abd5012e5680f97abd150de6036b2225c7dc0277)]:
  - @adobe/aio-commerce-lib-events@0.3.1
  - @adobe/aio-commerce-lib-auth@0.5.0
  - @adobe/aio-commerce-lib-api@0.2.1

## 0.4.4

### Patch Changes

- Updated dependencies [[`e0db24c`](https://github.com/adobe/aio-commerce-sdk/commit/e0db24c04aed9a6df72e80d5395aa41374570b6a)]:
  - @adobe/aio-commerce-lib-auth@0.4.0

## 0.4.3

### Patch Changes

- Updated dependencies [[`e2fb844`](https://github.com/adobe/aio-commerce-sdk/commit/e2fb8441fc1c3394bf2b197932bdc368511ab0ea)]:
  - @adobe/aio-commerce-lib-auth@0.3.4

## 0.4.2

### Patch Changes

- Updated dependencies [[`412af7a`](https://github.com/adobe/aio-commerce-sdk/commit/412af7a0b0a40f24b6fddafc7de76807de800724)]:
  - @adobe/aio-commerce-lib-core@0.4.1
  - @adobe/aio-commerce-lib-auth@0.3.3

## 0.4.1

### Patch Changes

- Updated dependencies [[`08edb37`](https://github.com/adobe/aio-commerce-sdk/commit/08edb372c6b1a97ffed26d5f84b1c189bd6bd330), [`0b37a82`](https://github.com/adobe/aio-commerce-sdk/commit/0b37a821f3a7d8c8acd1d2bb16e12b55a5ec7c71)]:
  - @adobe/aio-commerce-lib-auth@0.3.2

## 0.4.0

### Minor Changes

- [#46](https://github.com/adobe/aio-commerce-sdk/pull/46) [`4b75585`](https://github.com/adobe/aio-commerce-sdk/commit/4b75585c0d27bd472de3277be5ddaf6a977664de) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Removed namespaced exports from index module

### Patch Changes

- Updated dependencies [[`4b75585`](https://github.com/adobe/aio-commerce-sdk/commit/4b75585c0d27bd472de3277be5ddaf6a977664de)]:
  - @adobe/aio-commerce-lib-core@0.4.0
  - @adobe/aio-commerce-lib-auth@0.3.1

## 0.3.0

### Patch Changes

- Updated dependencies [[`9885eee`](https://github.com/adobe/aio-commerce-sdk/commit/9885eee5849ba7939b2067d3357e677beced3774), [`9885eee`](https://github.com/adobe/aio-commerce-sdk/commit/9885eee5849ba7939b2067d3357e677beced3774)]:
  - @adobe/aio-commerce-lib-auth@0.3.0
  - @adobe/aio-commerce-lib-core@0.3.0

## 0.2.0

### Minor Changes

- [#18](https://github.com/adobe/aio-commerce-sdk/pull/18) [`aadbff1`](https://github.com/adobe/aio-commerce-sdk/commit/aadbff1acd08120f9d5cb8db4e3c849f552d8c79) Thanks [@jnatherley](https://github.com/jnatherley)! - Introduces the `aio-commerce-lib-core` package, which contains core utilities for the AIO Commerce SDK. It includes:
  - A `Result` type based on Rust's `Result` type, to do better error handling.
  - A set of validation utilities, including pretty printing of validation errors, and custom validation error types.
  - Refactor aio-commerce-lib-auth to use aio-commerce-lib-core

  Implements validation for the `aio-commerce-lib-auth` operations via `valibot`.

### Patch Changes

- Updated dependencies [[`aadbff1`](https://github.com/adobe/aio-commerce-sdk/commit/aadbff1acd08120f9d5cb8db4e3c849f552d8c79)]:
  - @adobe/aio-commerce-lib-auth@0.2.0
  - @adobe/aio-commerce-lib-core@0.2.0

## 0.1.0

### Minor Changes

- [#11](https://github.com/adobe/aio-commerce-sdk/pull/11) [`97e031f`](https://github.com/adobe/aio-commerce-sdk/commit/97e031ffc19d882293653c5bbbb0210a6d0199b2) Thanks [@iivvaannxx](https://github.com/iivvaannxx)! - Initial alpha release. This release is not yet ready for use yet. You may be able to install it, but if you do, expect breaking changes.

### Patch Changes

- Updated dependencies [[`97e031f`](https://github.com/adobe/aio-commerce-sdk/commit/97e031ffc19d882293653c5bbbb0210a6d0199b2)]:
  - @adobe/aio-commerce-lib-auth@0.1.0
