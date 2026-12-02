---
"@adobe/aio-commerce-lib-app": patch
"@adobe/aio-commerce-lib-auth": patch
"@adobe/aio-commerce-lib-config": patch
---

The deprecated CLI commands that write `.env` now quote values with `#`, quotes or whitespace so they read back as written. They create a missing `.env` without a leading blank line and end the file with a newline.
