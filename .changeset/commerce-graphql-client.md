---
"@adobe/aio-commerce-lib-api": minor
---

Add `commerceGraphQL` and `execute` in `@adobe/aio-commerce-lib-api/graphql`, which send GraphQL requests to the storefront API of a SaaS instance without credentials, to its Admin GraphQL API with an IMS token, or to a PaaS instance, and return the data or a `CommerceGraphQLError` with the response's errors.
