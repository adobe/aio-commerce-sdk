---
"@adobe/aio-commerce-lib-core": patch
---

`isSuccessResponse` and `isErrorResponse` accept only plain objects as a response, its body and its headers; a class instance no longer passes.
