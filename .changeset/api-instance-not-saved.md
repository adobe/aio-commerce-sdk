---
"@adobe/aio-cli-plugin-commerce-api": minor
---

The commands send your aio login to a PaaS instance only when it is saved on this computer, as the selection or an alias. A PaaS URL you only type fails with `instance-not-saved` and exit 2 before anything is sent, `--dry-run` included, so a typo never receives your token. Save it with `aio commerce instance alias <URL> <NAME>`. With your own `-H "Authorization: ..."`, the command doesn't read your login and skips the check.
