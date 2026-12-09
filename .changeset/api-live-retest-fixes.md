---
"@adobe/aio-cli-plugin-commerce-api": patch
---

- When `-H` sets `Authorization`, a 401 or 403, and a GraphQL error that refuses the token or the access, ask about the token you gave with `--header` in `possibleCauses`, not about your aio login.
- On the storefront API of a SaaS instance, `--store` or `--website` without `--store-view` sends every Catalog Service header too. The command reads the codes you leave out from the instance: a store stands for its default store view, and a website for the default store view of its default store. A `--store` or `--website` the instance doesn't have fails with `invalid-input`.
- `--dry-run` shows the Catalog Service headers by their names, such as `Magento-Store-Code`, and `api http --dry-run --store-view` on SaaS shows the `Store` header.
- `--paginate` shows a spinner that names the page it reads, from the second page on, where a prompt could run.
