# `@adobe/aio-commerce-lib-core` Documentation

## Overview

This package provides core utilities for the Adobe Commerce SDK libraries:

- **[Error Handling](./guides/error-handling.md)**: Custom error classes with enhanced debugging capabilities
- **[Response Helpers](./guides/response-helpers.md)**: Standardized response builders for Adobe I/O Runtime actions
- **[Params Utilities](./guides/params-utilities.md)**: Runtime action parameter validation helpers
- **[Headers Utilities](./guides/headers-utilities.md)**: HTTP header extraction and validation helpers
- **Commerce Environment**: Shared schema and constants for the Commerce environment (`"paas"` / `"saas"`)

## API Reference

For a complete list of all available types, functions, and classes, see the [API Reference](./api-reference/README.md).

## Internal Entrypoints

The package also exposes entrypoints under `@adobe/aio-commerce-lib-core/internal/*`. They are shared by the other Adobe Commerce SDK libraries and are not part of the public API: they can change in any release, so don't import them from your application. Maintainers can find them documented in the [Internal Entrypoints guide](./internal/README.md).

## Quick Start

### Error Handling

```typescript
import { CommerceSdkErrorBase } from "@adobe/aio-commerce-lib-core/error";

class ApiError extends CommerceSdkErrorBase {
  constructor(
    message: string,
    public statusCode: number,
  ) {
    super(message, {});
  }
}

throw new ApiError("Request failed", 500);
```

[Read the Error Handling Guide →](./guides/error-handling.md)

### Response Helpers

```typescript
import {
  ok,
  badRequest,
  isSuccessResponse,
  isErrorResponse,
} from "@adobe/aio-commerce-lib-core/responses";

// Success response using string shorthand
return ok("User retrieved");

// Error response using string shorthand
return badRequest("Invalid input");

// Or use full object syntax for additional data
return ok({ body: { message: "User retrieved", id: "123" } });

// Narrow unknown values before reading response fields
const result = await runAction(params);
if (isSuccessResponse(result)) {
  console.log(result.statusCode);
}

if (isErrorResponse(result)) {
  console.log(result.error.statusCode);
}
```

[Read the Response Helpers Guide →](./guides/response-helpers.md)

### Params Utilities

```typescript
import { allNonEmpty } from "@adobe/aio-commerce-lib-core/params";
import { badRequest } from "@adobe/aio-commerce-lib-core/responses";

function main(params) {
  if (!allNonEmpty(params, ["apiKey", "userId"])) {
    return badRequest({ body: { message: "Missing required parameters" } });
  }

  const { apiKey, userId } = params;
  // Use validated parameters...
}
```

[Read the Params Utilities Guide →](./guides/params-utilities.md)

### Headers Utilities

```typescript
import {
  getHeadersFromParams,
  createHeaderAccessor,
  parseBearerToken,
} from "@adobe/aio-commerce-lib-core/headers";

function main(params) {
  const headers = getHeadersFromParams(params);
  const { xApiKey, authorization } = createHeaderAccessor(headers, [
    "x-api-key",
    "Authorization",
  ]);

  const { token } = parseBearerToken(authorization);
  // Use validated headers and token...
}
```

[Read the Headers Utilities Guide →](./guides/headers-utilities.md)

### Commerce Environment

```typescript
import {
  COMMERCE_ENVS,
  CommerceEnvSchema,
  CommerceEnvArraySchema,
} from "@adobe/aio-commerce-lib-core/commerce";
import * as v from "valibot";

// The supported Commerce environments: ["paas", "saas"]
COMMERCE_ENVS;

// Validate a single environment value.
v.parse(CommerceEnvSchema, "paas");

// Validate a non-empty array of environments (e.g. to scope a field or resource).
v.parse(CommerceEnvArraySchema, ["paas", "saas"]);
```
