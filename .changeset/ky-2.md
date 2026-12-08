---
"@adobe/aio-commerce-lib-api": major
"@adobe/aio-commerce-lib-events": major
"@adobe/aio-commerce-lib-webhooks": major
"@adobe/aio-commerce-lib-admin-ui": major
"@adobe/aio-commerce-lib-app": major
"@adobe/aio-commerce-lib-config": major
"@adobe/aio-commerce-sdk": major
---

Send requests with ky 2 instead of ky 1. The HTTP clients, `fetchOptions` and the errors the endpoints throw now follow ky 2, so code that passes ky options or reads a failed request changes as ky's [migration guide](https://github.com/sindresorhus/ky/releases/tag/v2.0.0) says:

- Hooks take one object: `beforeRequest: [({ request, options }) => {}]` instead of `[(request, options) => {}]`, and the same for `afterResponse` and `beforeError`.
- `prefixUrl` is now `prefix`.
- An `HTTPError` has already read the response body into `error.data`, the parsed JSON or the text, so `error.response.json()` and `error.response.text()` fail. Read `error.data` instead. `unwrapHttpError` does.
- `.json()` throws on an empty body or a `204` instead of returning an empty string.
- `searchParams` adds to the query of the URL instead of replacing it.

The clients also have ky 2's `query` method. Apps that also import `ky` themselves need ky 2 for its types to match.
