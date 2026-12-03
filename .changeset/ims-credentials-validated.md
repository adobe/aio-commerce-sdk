---
"@adobe/aio-commerce-lib-app": patch
"@adobe/aio-commerce-lib-auth": patch
---

The command that copies the IMS credentials into the project's environment file now stops with a validation error when the workspace credentials or the IMS context in aio's config don't have the expected shape.
