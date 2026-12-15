---
"@adobe/aio-cli-plugin-commerce-app": patch
---

`aio commerce app init`, `aio commerce app migrate` and the lib-app hint install `@adobe/aio-commerce-lib-app` at `^3.0.0-0`, so they also find the 3.0.0 alpha versions in a registry that doesn't have 3.0.0 yet.
