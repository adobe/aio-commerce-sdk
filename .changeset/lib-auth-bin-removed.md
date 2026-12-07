---
"@adobe/aio-commerce-lib-auth": major
---

Remove the `sync-ims-credentials` command of the `aio-commerce-lib-auth` binary. It now prints what to do instead and exits with code 1. No command replaces it.

To migrate, remove `aio-commerce-lib-auth sync-ims-credentials` from your hooks and scripts, and add the `include-ims-credentials: true` annotation to each action that needs the OAuth Server-to-Server credentials:

```yaml
actions:
  my-action:
    function: actions/my-action/index.js
    annotations:
      include-ims-credentials: true
```
