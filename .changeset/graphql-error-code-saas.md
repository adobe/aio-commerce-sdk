---
"@adobe/aio-commerce-lib-api": patch
"@adobe/aio-cli-plugin-commerce-api": patch
---

`AdobeCommerceGraphQLClient` reads a GraphQL error's code from its `code` or `classification` extension when it has no known `category`, as the GraphQL services of a SaaS instance send it. A SaaS error such as a failed validation or a missing resource now gets `INVALID_INPUT` or `NOT_FOUND` instead of `UNKNOWN`, so `aio commerce api graphql` exits with 3 for a resource SaaS doesn't find.
