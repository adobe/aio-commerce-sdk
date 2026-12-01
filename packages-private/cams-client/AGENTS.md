# `@aio-commerce-sdk/cams-client` Package

## What it is

A client of the Commerce App Management Service (CAMS) API, and nothing more. It knows no user flows: a flow such as "unassociate an app" (uninstall it, follow the run, then delete the extension) belongs to the tool that runs it, such as a CLI command, not to this package.

- Each endpoint function mirrors the contract of its route, legacy answers included, with no separate legacy functions. For example, `startInstallation` takes an optional `planId` because its route accepts a start without one.
- The answers that CAMS documents for a route, such as `stale-plan`, `in-progress` or a preview's 204, come back as typed outcomes whose `kind` names them. Every other failure (network, timeout, 5xx, auth, a body that does not match its schema) throws `CamsClientError`.
- Endpoint functions are standalone and tree-shakeable. Each takes the `CamsHttpClient` first, then its parameters and the ky options: `(httpClient, params, fetchOptions)`. The `follow*Run` functions have the same shape. `createCams*ApiClient` binds all of them and `createCustomCams*ApiClient` binds the ones you pass. Don't wrap them in a client class or group them in objects per resource.
- Endpoints live in `source/api/<resource>/endpoints.ts`, with the resource named after its API path (`installation`, `upgrades`). The response handling of an endpoint lives inside its function.
- The client runs in browsers too. Code under `source/` imports no `node:` modules, and Biome's `noNodejsModules` rule enforces it. Tests may use Node.js modules.

## Tests

- Test at the mocking boundary by default. For HTTP the boundary is the network, mocked with msw through `test/fixtures/clients.ts`. ky, valibot and the code of this package run for real. The clock is a boundary too, so fake timers are fine for polling and timeouts.
- Write a unit test only for code that needs no mocks, such as `readErrorAnswer` or `readRefusal`. A test that needs `vi.mock` or `vi.fn` over this package's code is an integration test written wrong.
- Test each behavior once. Shared paths (error mapping, headers, retries) are tested once, not once per endpoint. What is specific to one endpoint, such as which refusal codes it accepts, is tested for that endpoint. A new endpoint with its own refusal list gets a row in the refusal table of `test/integration/api/lifecycle.test.ts`, with a code that its list has and every other list its outcome type accepts lacks.
- Don't write tautological tests: no constant asserted against itself, no `toBeDefined()` on something just built, no mock that returns what the test told it to, nothing the types already guarantee.
- Take expected values from literals or the CAMS contract, never from a computation that mirrors the code. A new test must fail on the code before the change.
