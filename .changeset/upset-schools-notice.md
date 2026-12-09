---
"@adobe/aio-commerce-lib-core": patch
---

`isSuccessResponse` and `isErrorResponse` now accept only plain objects as a response, its body and its headers, so a class instance no longer passes.
