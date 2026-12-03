# `createRetryState()`

```ts
function createRetryState(failedState: FailedWorkflowState): InProgressWorkflowState;
```

Defined in: [aio-commerce-lib-app/source/management/common/workflow/retry.ts:24](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-app/source/management/common/workflow/retry.ts#L24)

Creates a retry state from a failed state.
Preserves succeeded steps and their data so the workflow resumes from
the failed step rather than restarting from scratch.

## Parameters

| Parameter     | Type                                                            |
| ------------- | --------------------------------------------------------------- |
| `failedState` | [`FailedWorkflowState`](../type-aliases/FailedWorkflowState.md) |

## Returns

[`InProgressWorkflowState`](../type-aliases/InProgressWorkflowState.md)
