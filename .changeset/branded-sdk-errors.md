---
"@adobe/aio-commerce-lib-core": minor
---

`instanceof CommerceSdkErrorBase` and `instanceof CommerceSdkValidationError` now match errors thrown by another copy of the library, such as a second installed version or a bundled build. Subclasses can declare a brand under the new `CommerceSdkErrorBase.brandKey` key to get the same behavior.
