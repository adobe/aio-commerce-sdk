# `@adobe/aio-cli-plugin-commerce-api` Usage

The `aio commerce api` commands send one request to a Commerce instance and print what Commerce answered. They use the instance `--instance` names, else the one the `.aio` of the current folder selects, else the default that `aio commerce instance use` selects, and the token of your aio login.

Your aio login goes to a PaaS instance only when the instance is saved on this computer: selected with `aio commerce instance use`, selected by the folder's `.aio`, or named by an alias. A PaaS URL you only type fails with `instance-not-saved` before anything is sent, `--dry-run` included, so a typo or a URL someone gave you never receives your token. Save it with `aio commerce instance alias <URL> <NAME>` and pass the alias. A SaaS base URL is always on Adobe's host, so it needs no saving.

## `aio commerce api http`

Sends an HTTP request to the instance's REST API. The path is relative to the REST API, so the same command works on SaaS and PaaS: a leading `/V1` is optional, and `--store-view` goes where the instance takes it, in the path on PaaS (`all` when omitted) or in the `Store` header on SaaS.

```bash
aio commerce api http GET products/MB01
aio commerce api http GET "orders?searchCriteria[pageSize]=10" --json
aio commerce api http POST orders --data @order.json --store-view default
aio commerce api http DELETE products/MB01 --dry-run
aio commerce api http GET "products?searchCriteria[pageSize]=200" --paginate
```

- `--data` takes the body, or `@` and a file's path. It goes as JSON unless `-H, --header` sets `Content-Type`. GET and HEAD take no body.
- The REST API of a SaaS instance answers HEAD with 405, so a HEAD request to it always fails with `commerce-request-failed`. Use GET there.
- `-H, --header NAME:VALUE` adds a header, and can repeat. It replaces a header the command sets, `Authorization` included, so `-H "Authorization: Bearer <token>"` sends another token instead of your aio login's. The command then doesn't read your login, and sends the token to a PaaS instance that isn't saved.
- The body prints on stdout: a JSON body indented by two spaces, as `api graphql` prints its answer, and any other body as Commerce sent it. With `--json`, stdout holds `{ "status": 200, "body": ... }`, where `body` is the JSON Commerce sent, its text, or `null` when it was empty.
- GET and HEAD are tried again, at most twice, after a network failure or a 408, 413, 429 or 5xx answer, honoring `Retry-After`. Other methods are sent once. Without `--json`, the first retry prints a notice on stderr. When the last try fails too, the error has a `Retries` row, and `details.retries` holds the count.
- `--paginate` gets every page of a list, such as `products` or `orders`, by setting `searchCriteria[currentPage]`, with 100 items a page unless the path sets `searchCriteria[pageSize]`. It stops once it has `total_count` items or a page is empty, and prints one list with every item and the first page's other fields. GET only.

## `aio commerce api graphql`

Sends a GraphQL request as a POST. The argument is the document, a JSON body with `query`, `variables` and `operationName`, or `@` and the path of a file that holds either.

```bash
aio commerce api graphql "{ storeConfig { store_code } }"
aio commerce api graphql @product-query.json --store-view default
aio commerce api graphql @orders.graphql --admin --instance https://na1.api.commerce.adobe.com/<tenant-id>
aio commerce api graphql @product.graphql --variables '{"sku":"MB01"}'
aio commerce api graphql @products.graphql -F search=bag -F pageSize=20 --paginate
```

- `--variables` takes the values of the document's variables as a JSON object, or `@` and the path of a file that holds one, so a `.graphql` file can be sent as it is. They override the `variables` of a JSON body.
- `-F, --field NAME=VALUE` sets one variable and can repeat. A value that is JSON, such as `20`, `true` or `{"eq":"MB01"}`, goes as that JSON, `@` and a path as the file's text, and any other value as a string; quote a number as JSON, `-F 'sku="123"'`, to send it as a string. It overrides `--variables`.
- `--operation NAME` picks the operation of a document with several. It replaces the `operationName` of a JSON body.
- `-H, --header NAME:VALUE` adds a header, as for `http`, such as a customer token for the queries of a signed-in customer.
- `--store-view CODE` sends the `Store` header. On the storefront API of a SaaS instance it also sends the Catalog Service headers that queries such as `productSearch` need: `Magento-Store-View-Code`, `Magento-Store-Code` and `Magento-Website-Code`. `--store CODE` and `--website CODE` send them too, and any of the three is enough: the command reads the codes you leave out from the instance's REST lists, with your aio login. A store stands for its default store view, and a website for the default store view of its default store. A code you give wins. `--store` and `--website` are for the SaaS storefront API only.
- `--paginate` gets every page of the first list in the answer that has `items` and `page_info { total_pages }`, such as `products`. The document declares `$currentPage` and passes it to the list's `currentPage` argument; the command sets it from 1 to `total_pages` and prints the first page's answer with every item.

| Instance | API | Token |
| --- | --- | --- |
| SaaS | the storefront API, `<base URL>/graphql` | none; the storefront API rejects IMS tokens |
| SaaS with `--admin` | the Admin GraphQL API, `<base URL>/admin/graphql` | your aio login |
| PaaS | `<base URL>/graphql` | your aio login |

The response prints on stdout. With `--json`, stdout holds `{ "status": 200, "body": { "data": ... } }`. When the response has GraphQL errors, the command prints it, lists the errors on stderr and exits with 1. The request is sent once.

## Both commands

- `--timeout <duration>` sets how long a command waits for each answer, such as `30s` or `2m`. It is 15s by default.
- `--paginate` prints nothing until it has every page. On a terminal, a spinner names the page it reads from the second page on. It refuses a list of more than 1000 pages after the first page, with `too-many-pages`. When a page after the first fails, the error is that page's, and `details` also holds `page` and `rowsFetched`, the number of items the pages before it held.

## Exit codes and errors

| Code | Exit | When |
| --- | --- | --- |
| `missing-input` | 2 | No instance is given or selected. |
| `instance-not-saved` | 2 | Your aio login would go to a PaaS instance that isn't saved on this computer. `details.baseUrl` holds its base URL. |
| `invalid-input` | 2 | A path outside the REST API, a header without `NAME:VALUE`, a body on GET or HEAD, `--variables` that isn't a JSON object, a field without `NAME=VALUE`, a file that can't be read, `--admin` on PaaS, `--website` or `--store` outside the SaaS storefront API, a `--store-view`, `--store` or `--website` the instance doesn't have, `--paginate` on a method other than GET, or a GraphQL document or answer that `--paginate` can't page. |
| `commerce-request-failed` | 3 for a 404, else 1 | Commerce answered with an HTTP error. `details` holds the status, Commerce's message and the body. A 401 or 403 also names its possible causes, in `possibleCauses` with `--json`: about your aio login, or about the token of `-H` when it sets `Authorization`. |
| `graphql-error` | 3 when the first error says not found, else 1 | The GraphQL response has errors. `details` holds the body. An error that refuses the login or the access names its possible causes, as a 401 or 403 does. |
| `invalid-graphql-response` | 1 | The answer isn't a GraphQL response, such as a login page. |
| `too-many-pages` | 1 | The list has more than 1000 pages for `--paginate`. `details.pages` holds how many. Filter the list or ask for bigger pages. |
| `commerce-unreachable` | 1 | No answer: a network failure, running out of `--timeout`, or a redirect, which the commands never follow. After a request that may change something, check its effect before you send it again. |

Selecting the instance and reading the login can fail with the instance plugin's and the core package's codes, such as `org-mismatch` and `not-logged-in`.

`--verbose` logs each request on stderr: the method, the URL, the status, the time it took and Commerce's `x-request-id`, the body of an HTTP error, and each retry.
