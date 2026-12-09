---
"@adobe/aio-commerce-lib-core": patch
---

Fix `isSuccessResponse` and `isErrorResponse` accepting a class instance as a response, its body or its headers. They now accept only plain objects, as intended.
