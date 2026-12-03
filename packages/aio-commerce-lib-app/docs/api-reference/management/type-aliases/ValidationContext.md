# `ValidationContext`

```ts
type ValidationContext = Omit<LifecycleContext, "customScripts">;
```

Defined in: [aio-commerce-lib-app/source/management/common/workflow/step.ts:72](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-app/source/management/common/workflow/step.ts#L72)

A narrowed context available to step `validate` handlers.
Excludes `customScripts` — those only apply during execution, not pre-flight validation.
