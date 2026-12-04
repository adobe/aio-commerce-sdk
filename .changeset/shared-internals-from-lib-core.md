---
"@adobe/aio-commerce-lib-admin-ui": patch
"@adobe/aio-commerce-lib-app": patch
"@adobe/aio-commerce-lib-auth": patch
"@adobe/aio-commerce-lib-config": patch
"@adobe/aio-commerce-lib-events": patch
---

Load shared internals from `@adobe/aio-commerce-lib-core` instead of bundling a private copy, so applications that use several SDK libraries install that code once.
