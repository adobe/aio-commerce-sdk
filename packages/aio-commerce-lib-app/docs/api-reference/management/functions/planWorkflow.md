# `planWorkflow()`

```ts
function planWorkflow(options: PlanWorkflowOptions): Promise<PlanWorkflowResult>;
```

Defined in: [aio-commerce-lib-app/source/management/common/workflow/plan.ts:52](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-app/source/management/common/workflow/plan.ts#L52)

Runs each resource planner in order and aggregates its plans and issues.

## Parameters

| Parameter | Type                  | Description                                                     |
| --------- | --------------------- | --------------------------------------------------------------- |
| `options` | `PlanWorkflowOptions` | Options for planning every resource-capable leaf in a workflow. |

## Returns

`Promise`\<`PlanWorkflowResult`\>
