# `@adobe/aio-cli-plugin-commerce-api` Usage

The `aio commerce api` commands send one request to a Commerce instance and print what Commerce answered. They use the instance `--instance` names, else the one the `.aio` of the current folder selects, else the default that `aio commerce instance use` selects, and the token of your aio login.

## `aio commerce api http`

Sends an HTTP request to the instance's REST API. The path is relative to the REST API, so the same command works on SaaS and PaaS: a leading `/V1` is optional, and `--store` goes where the instance takes it, in the path on PaaS (`all` when omitted) or in the `Store` header on SaaS.

```bash
aio commerce api http GET products/MB01
aio commerce api http GET "orders?searchCriteria[pageSize]=10" --json
aio commerce api http POST orders --data @order.json --store default
aio commerce api http DELETE products/MB01 --dry-run
```

- `--data` takes the body, or `@` and a file's path. It goes as JSON unless `-H, --header` sets `Content-Type`. GET and HEAD take no body.
- `-H, --header NAME:VALUE` adds a header, and can repeat.
- The body prints on stdout as Commerce sent it. With `--json`, stdout holds `{ "status": 200, "body": ... }`, where `body` is the JSON Commerce sent, its text, or `null` when it was empty.
- GET and HEAD are tried again, at most twice, after a network failure or a 408, 413, 429 or 5xx answer, honoring `Retry-After`. Other methods are sent once.

## `aio commerce api graphql`

Sends a GraphQL request as a POST. The argument is the document, a JSON body with `query`, `variables` and `operationName`, or `@` and the path of a file that holds either.

```bash
aio commerce api graphql "{ storeConfig { store_code } }"
aio commerce api graphql @product-query.json --store default
aio commerce api graphql @orders.graphql --admin --instance https://na1.api.commerce.adobe.com/<tenant-id>
aio commerce api graphql @product.graphql --variables '{"sku":"MB01"}'
```

`--variables` takes the values of the document's variables as a JSON object, or `@` and the path of a file that holds one, so a `.graphql` file can be sent as it is. They override the `variables` of a JSON body.

| Instance | API | Token |
| --- | --- | --- |
| SaaS | the storefront API, `<base URL>/graphql` | none; the storefront API rejects IMS tokens |
| SaaS with `--admin` | the Admin GraphQL API, `<base URL>/admin/graphql` | your aio login |
| PaaS | `<base URL>/graphql` | your aio login |

The response prints on stdout. With `--json`, stdout holds `{ "status": 200, "body": { "data": ... } }`. When the response has GraphQL errors, the command prints it, lists the errors on stderr and exits with 1. The request is sent once.

## Exit codes and errors

| Code | Exit | When |
| --- | --- | --- |
| `missing-input` | 2 | No instance is given or selected. |
| `invalid-input` | 2 | A path outside the REST API, a header without `NAME:VALUE`, a body on GET or HEAD, `--variables` that isn't a JSON object, a file that can't be read, or `--admin` on PaaS. |
| `commerce-request-failed` | 3 for a 404, else 1 | Commerce answered with an HTTP error. `details` holds the status, Commerce's message and the body. |
| `graphql-error` | 3 when the first error's category is not found, else 1 | The GraphQL response has errors. `details` holds the body. |
| `invalid-graphql-response` | 1 | The answer isn't a GraphQL response, such as a login page. |
| `commerce-unreachable` | 1 | No answer: a network failure, a timeout after 15 seconds, or a redirect, which the commands never follow. After a request that may change something, check its effect before you send it again. |

Selecting the instance and reading the login can fail with the instance plugin's and the core package's codes, such as `org-mismatch` and `not-logged-in`.

`--verbose` logs each request on stderr: the method, the URL, the status, the time it took and Commerce's `x-request-id`, the body of an HTTP error, and each retry.
