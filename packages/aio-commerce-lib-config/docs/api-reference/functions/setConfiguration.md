# `setConfiguration()`

```ts
function setConfiguration(
   request: SetConfigurationRequest, 
   selector: SelectorBy, 
   options?: ConfigOptions
): Promise<SetConfigurationResponse>;
```

Defined in: [config-manager.ts:595](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/config-manager.ts#L595)

Sets configuration values for a scope.

This function updates configuration values for a specific scope. The provided values
are merged with existing configuration, and the origin is set to the current scope.
Configuration values are inherited from parent scopes unless explicitly overridden.
Updated fields marked with `requiredFor: ["save"]` must resolve to a non-empty value after the update.
Unsetting such a field is allowed when an inherited value or default is present.

## Parameters

| Parameter  | Type                                                                    | Description                                                    |
| ---------- | ----------------------------------------------------------------------- | -------------------------------------------------------------- |
| `request`  | [`SetConfigurationRequest`](../type-aliases/SetConfigurationRequest.md) | Configuration set request containing the config values to set. |
| `selector` | [`SelectorBy`](../type-aliases/SelectorBy.md)                           | Scope selector specifying how to identify the scope.           |
| `options?` | [`ConfigOptions`](../type-aliases/ConfigOptions.md)                     | Optional library configuration options for cache timeout.      |

## Returns

`Promise`\<[`SetConfigurationResponse`](../type-aliases/SetConfigurationResponse.md)\>

Updated scope and configuration values.

## Throws

If audit preparation or persistence fails.
A `CONFIGURATION_SAVED_WITHOUT_AUDIT` error means live values were already saved.

## Example

```typescript
import { setConfiguration, byScopeId, byCodeAndLevel } from "@adobe/aio-commerce-lib-config";

// Set configuration by scope ID
const result1 = await setConfiguration(
  {
    config: [
      { name: "api_key", value: "your-api-key-here" },
      { name: "enable_feature", value: true },
    ],
  },
  byScopeId("scope-123")
);

// Set configuration by code and level
const result2 = await setConfiguration(
  {
    config: [
      { name: "timeout", value: 5000 },
      { name: "retry_count", value: 3 },
    ],
  },
  byCodeAndLevel("website", "website")
);

console.log(result2.message); // "Configuration values updated successfully"
console.log(result2.scope); // Updated scope information
console.log(result2.config); // Array of updated config values
```
