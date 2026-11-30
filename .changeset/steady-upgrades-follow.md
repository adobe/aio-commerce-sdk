---
"@adobe/aio-commerce-lib-app": patch
---

The `post-app-deploy` hook now keeps following an upgrade when the Commerce App Management Service answers 408, 425, 429, 500 or 504 without saying whether to retry, as it already did for 502 and 503.
