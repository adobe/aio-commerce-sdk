# `@aio-commerce-sdk/cams-client`

Client of the Commerce App Management Service (CAMS), the service behind app installation, association and upgrades in Adobe Commerce. It is intended for internal use by other SDK packages and tools, which bundle it. Its runtime code imports no Node.js built-ins, so it also runs in browsers.

## Usage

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

The workspace client sends no Commerce instance headers. The instance client sends them with every request, as every `/v1/extensions` route needs them. To bind only some functions, pass them to `createCustomCamsWorkspaceApiClient` or `createCustomCamsInstanceApiClient`.

Each function returns the documented answers of CAMS as outcomes whose `kind` names them, such as `planned`, `started`, `stale-plan` or `in-progress`. Every other failure throws a `CamsClientError`, whose `code`, `status`, `retryable` and `origin` tell what went wrong and whether CAMS or the app refused the request. `followUpgradeRun`, `followInstallationRun` and `followUninstallationRun` sync a run until it succeeds or fails. They stop when the `signal` of their options aborts, and throw the last failure after `maxConsecutiveFailures` syncs in a row failed in a way that can pass (10 by default). `startInstallation` and `startUninstallation` also take no `planId`, for an app without lifecycle plans or after a preview returned `no-plan`.

## Contributing

This package is part of the Adobe Commerce SDK monorepo. Refer to the [Contributing Guide](https://github.com/adobe/aio-commerce-sdk/blob/main/.github/CONTRIBUTING.md) and [Development Guide](https://github.com/adobe/aio-commerce-sdk/blob/main/.github/DEVELOPMENT.md) for information on development setup and guidelines.
