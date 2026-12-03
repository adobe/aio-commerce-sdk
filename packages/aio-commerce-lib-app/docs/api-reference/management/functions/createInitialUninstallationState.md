# ~~`createInitialUninstallationState()`~~

```ts
function createInitialUninstallationState(options: CreateInitialUninstallationStateOptions): InProgressWorkflowState;
```

Defined in: [aio-commerce-lib-app/source/management/deprecated/runner.ts:233](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-app/source/management/deprecated/runner.ts#L233)

Creates an initial uninstallation state from the config and step definitions.

## Parameters

| Parameter | Type                                                                                                    |
| --------- | ------------------------------------------------------------------------------------------------------- |
| `options` | [`CreateInitialUninstallationStateOptions`](../type-aliases/CreateInitialUninstallationStateOptions.md) |

## Returns

[`InProgressWorkflowState`](../type-aliases/InProgressWorkflowState.md)

## Deprecated

The pre-lifecycle engine is removed in the next major. Drive installs
and uninstalls through the installation runtime action, which runs the lifecycle
plan/apply engine.
