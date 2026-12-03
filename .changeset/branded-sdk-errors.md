---
"@adobe/aio-commerce-lib-core": minor
---

`instanceof CommerceSdkErrorBase` and `instanceof CommerceSdkValidationError` now also match errors from another installed or bundled copy of the library. Your own subclass gets the same when it declares a brand under the new `CommerceSdkErrorBase.brandKey`.
