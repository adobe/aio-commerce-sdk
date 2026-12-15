---
"@adobe/aio-commerce-lib-app": patch
---

Install, upgrade and uninstall no longer wait for each progress save, and no longer read the installation state before every save. They make far fewer requests to Adobe State, so they finish faster and no longer stall on its rate limit.
