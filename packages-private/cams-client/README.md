# `@aio-commerce-sdk/cams-client`

Client of the Commerce App Management Service (CAMS), the service behind app installation, association and upgrades in Adobe Commerce. It is intended for internal use by other SDK packages and tools, which bundle it. Its runtime code imports no Node.js built-ins, so it also runs in browsers.

## Usage

```ts
import { createCamsInstanceClient } from "@aio-commerce-sdk/cams-client";

const client = createCamsInstanceClient(
  { auth: { getToken: async () => token, orgId: "<ims-org-id>@AdobeOrg" } },
  { baseUrl: "https://commerce.example.com", env: "saas" },
);

const plan = await client.planUpgrade({ extensionId: "<extension-id>" });
```

## Contributing

This package is part of the Adobe Commerce SDK monorepo. Refer to the [Contributing Guide](https://github.com/adobe/aio-commerce-sdk/blob/main/.github/CONTRIBUTING.md) and [Development Guide](https://github.com/adobe/aio-commerce-sdk/blob/main/.github/DEVELOPMENT.md) for information on development setup and guidelines.
