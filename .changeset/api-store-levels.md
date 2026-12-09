---
"@adobe/aio-cli-plugin-commerce-api": minor
---

`aio commerce api http` and `aio commerce api graphql` take the store view as `--store-view`, which replaces `--store`. On the storefront API of a SaaS instance, `api graphql` also sends the Catalog Service headers that queries such as `productSearch` need, and takes `--website` and `--store` for the store view's website and store. It reads the codes you don't give from the instance's REST lists.
