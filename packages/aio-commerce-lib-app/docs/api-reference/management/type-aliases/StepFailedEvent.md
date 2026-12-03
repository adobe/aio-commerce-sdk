# `StepFailedEvent`

```ts
type StepFailedEvent = StepEvent & {
  error: WorkflowError;
};
```

Defined in: [aio-commerce-lib-app/source/management/common/workflow/hooks.ts:46](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-app/source/management/common/workflow/hooks.ts#L46)

Event payload when a step fails.

## Type Declaration

### error

```ts
error: WorkflowError;
```

Error information.
