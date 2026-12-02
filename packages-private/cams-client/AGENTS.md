# `@aio-commerce-sdk/cams-client` Package

## What it is

A client of the Commerce App Management Service (CAMS) API, and nothing more. It knows no user flows: a flow such as "unassociate an app" belongs to the tool that runs it, not to this package.

- Each endpoint function mirrors the contract of its route, legacy answers included, with no separate legacy functions.
- The answers CAMS documents for a route come back as typed outcomes whose `kind` names them. Every other failure (network, timeout, 5xx, auth, a body that doesn't match its schema) throws `CamsClientError`.
- Endpoint functions are standalone and tree-shakeable, take the HTTP client first, and are bound into the API clients one line per endpoint. Don't wrap them in a client class or group them per resource.
- The client runs in browsers too: the source imports no Node.js modules. Tests may.
- JSDoc follows the SDK convention in the repository's root `AGENTS.md`. Other comments only for a quirk of CAMS or another external system, a lint suppression of a faulty rule, or a link to the issue behind a constraint, each in one short sentence.

## Tests

- Test at the mocking boundary: msw for HTTP, fake timers for polling and timeouts. ky, valibot and this package's code run for real.
- Unit tests only for code that needs no mocks. A test that needs `vi.mock` or `vi.fn` over this package's code is an integration test written wrong.
- Test each behavior once. Shared paths (error mapping, headers, retries) are tested once; what is specific to one endpoint, such as which refusal codes it accepts, is tested for that endpoint.
- No tautological tests: no constant asserted against itself, no `toBeDefined()` on something just built, no mock that returns what the test told it to, nothing the types already guarantee.
- Take expected values from literals or the CAMS contract, never from a computation that mirrors the code. A new test must fail on the code before the change.
