# `WorkflowRunState`

```ts
type WorkflowRunState = 
  | InProgressWorkflowState
  | SucceededWorkflowState
  | FailedWorkflowState;
```

Defined in: [aio-commerce-lib-app/source/management/common/workflow/types.ts:137](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-app/source/management/common/workflow/types.ts#L137)

The full workflow run state (persisted and returned by status endpoints).
Discriminated union by `status` field.
