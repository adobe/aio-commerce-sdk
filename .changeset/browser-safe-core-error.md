---
"@adobe/aio-commerce-lib-core": patch
---

The `error` module now loads in browsers. There, `toString()` returns the plain error string instead of the inspected output.
