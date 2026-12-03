# `@aio-commerce-sdk/cams-client` Documentation

## Overview

This package is a client of the Commerce App Management Service (CAMS), the service behind app installation, association and upgrades in Adobe Commerce. It calls the CAMS routes and nothing more: a flow such as unassociating an app belongs to the tool that runs it. Its runtime code imports no Node.js built-ins, so it also runs in browsers.

## API clients

The workspace client sends no Commerce instance headers. The instance client sends them with every request, as every `/v1/extensions` route needs them. To call only some routes, create a `CamsHttpClient` and pass it to the endpoint functions, such as `previewUpgrade`, which take it as their first argument.

```ts
import {
  createCamsInstanceApiClient,
  createCamsWorkspaceApiClient,
} from "@aio-commerce-sdk/cams-client";

const auth = { getToken: async () => token, orgId: "<ims-org-id>@AdobeOrg" };

const extension = await createCamsWorkspaceApiClient({ auth }).getWorkspaceExtension({
  workspaceId: "<workspace-id>",
});

const client = createCamsInstanceApiClient({
  auth,
  config: {
    commerceInstance: { baseUrl: "https://commerce.example.com", env: "saas" },
  },
});

const extensionId = "<extension-id>";
const preview = await client.previewUpgrade({ extensionId });
if (preview.kind !== "planned") {
  throw new Error(`No upgrade: ${preview.kind}`);
}

const started = await client.startUpgrade({ extensionId, planId: preview.preview.plan.id });
if (started.kind === "started") {
  for await (const run of client.followUpgradeRun({ extensionId, runId: started.run.id })) {
    console.log(run.status);
  }
}
```

## Outcomes and errors

Each function returns the documented answers of CAMS as outcomes whose `kind` names them, such as `planned`, `started`, `stale-plan` or `in-progress`. Every other failure throws a `CamsClientError`, whose `code`, `status`, `retryable` and `origin` tell what went wrong and whether CAMS or the app refused the request. `startInstallation` and `startUninstallation` can also be called without a `planId`, for an app without lifecycle plans or after a preview returned `no-plan`.

## Following a run

`followUpgradeRun`, `followInstallationRun` and `followUninstallationRun` sync a run until it succeeds or fails. They stop when the `signal` of their options aborts, and throw the last failure after `maxConsecutiveFailures` retryable failures in a row (10 by default).

## Testing

The `@aio-commerce-sdk/cams-client/testing` entry point mocks CAMS for the tests of code that calls it. It needs msw, an optional peer dependency, so import it only from tests: the runtime entry never loads it. `createCamsHandler` builds an msw handler for a CAMS route, at the production URL unless `baseUrl` says otherwise, and answers only the first request when `once` is set. The `SAMPLE_*` answers follow the client's schemas, so a change of the contract breaks them at type check, and `createCamsProblem` and `createCamsAppError` answer with a refusal of CAMS or of the app.

```ts
import {
  createCamsHandler,
  createCamsProblem,
  SAMPLE_EXTENSION,
} from "@aio-commerce-sdk/cams-client/testing";
import { HttpResponse } from "msw";

server.use(
  createCamsHandler("get", "/v1/extensions/ext-1", () =>
    HttpResponse.json({ ...SAMPLE_EXTENSION, currentStatus: "UNASSOCIATED" }),
  ),
  createCamsHandler("post", "/v1/extensions/ext-1/upgrades/preview", () =>
    createCamsProblem("already-current"),
  ),
);
```
