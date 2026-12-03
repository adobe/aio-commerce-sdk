# `resolveBusinessConfigSchema()`

```ts
function resolveBusinessConfigSchema(schema: (
  | {
  default: string;
  description?: string;
  env?: ("paas" | "saas")[];
  label?: string;
  name: string;
  options: {
     label: string;
     value: string;
  }[];
  requiredFor?: ("save" | "installation" | "upgrade")[];
  selectionMode: "single";
  type: "list";
}
  | {
  default?: string[];
  description?: string;
  env?: ("paas" | "saas")[];
  label?: string;
  name: string;
  options: {
     label: string;
     value: string;
  }[];
  requiredFor?: ("save" | "installation" | "upgrade")[];
  selectionMode: "multiple";
  type: "list";
}
  | {
  default?: string;
  description?: string;
  env?: ("paas" | "saas")[];
  label?: string;
  name: string;
  requiredFor?: ("save" | "installation" | "upgrade")[];
  type: "text";
}
  | {
  default?: boolean;
  description?: string;
  env?: ("paas" | "saas")[];
  label?: string;
  name: string;
  requiredFor?: ("save" | "installation" | "upgrade")[];
  type: "boolean";
}
  | {
  default: SingleDefaultFactory;
  description?: string;
  env?: ("paas" | "saas")[];
  label?: string;
  name: string;
  options: OptionsFactory;
  requiredFor?: ("save" | "installation" | "upgrade")[];
  selectionMode: "single";
  type: "dynamicList";
}
  | {
  default?: MultipleDefaultFactory;
  description?: string;
  env?: ("paas" | "saas")[];
  label?: string;
  name: string;
  options: OptionsFactory;
  requiredFor?: ("save" | "installation" | "upgrade")[];
  selectionMode: "multiple";
  type: "dynamicList";
}
  | {
  default?: "";
  description?: string;
  env?: ("paas" | "saas")[];
  label?: string;
  name: string;
  requiredFor?: ("save" | "installation" | "upgrade")[];
  type: "password";
}
  | {
  default?: string;
  description?: string;
  env?: ("paas" | "saas")[];
  label?: string;
  name: string;
  requiredFor?: ("save" | "installation" | "upgrade")[];
  type: "email";
}
  | {
  default?: string;
  description?: string;
  env?: ("paas" | "saas")[];
  label?: string;
  name: string;
  requiredFor?: ("save" | "installation" | "upgrade")[];
  type: "url";
}
  | {
  default?: string;
  description?: string;
  env?: ("paas" | "saas")[];
  label?: string;
  name: string;
  requiredFor?: ("save" | "installation" | "upgrade")[];
  type: "tel";
})[], params: RuntimeActionParams): Promise<ResolvedBusinessConfigSchema>;
```

Defined in: [modules/schema/utils.ts:137](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/modules/schema/utils.ts#L137)

Resolves any dynamic parts of a business configuration schema into a static
one suitable for validation, storage, and rendering.

## Parameters

| Parameter | Type                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Description                                                           |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `schema`  | ( \| \{ `default`: `string`; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `options`: \{ `label`: `string`; `value`: `string`; \}[]; `requiredFor?`: (`"save"` \| `"installation"` \| `"upgrade"`)[]; `selectionMode`: `"single"`; `type`: `"list"`; \} \| \{ `default?`: `string`[]; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `options`: \{ `label`: `string`; `value`: `string`; \}[]; `requiredFor?`: (`"save"` \| `"installation"` \| `"upgrade"`)[]; `selectionMode`: `"multiple"`; `type`: `"list"`; \} \| \{ `default?`: `string`; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `requiredFor?`: (`"save"` \| `"installation"` \| `"upgrade"`)[]; `type`: `"text"`; \} \| \{ `default?`: `boolean`; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `requiredFor?`: (`"save"` \| `"installation"` \| `"upgrade"`)[]; `type`: `"boolean"`; \} \| \{ `default`: `SingleDefaultFactory`; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `options`: `OptionsFactory`; `requiredFor?`: (`"save"` \| `"installation"` \| `"upgrade"`)[]; `selectionMode`: `"single"`; `type`: `"dynamicList"`; \} \| \{ `default?`: `MultipleDefaultFactory`; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `options`: `OptionsFactory`; `requiredFor?`: (`"save"` \| `"installation"` \| `"upgrade"`)[]; `selectionMode`: `"multiple"`; `type`: `"dynamicList"`; \} \| \{ `default?`: `""`; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `requiredFor?`: (`"save"` \| `"installation"` \| `"upgrade"`)[]; `type`: `"password"`; \} \| \{ `default?`: `string`; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `requiredFor?`: (`"save"` \| `"installation"` \| `"upgrade"`)[]; `type`: `"email"`; \} \| \{ `default?`: `string`; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `requiredFor?`: (`"save"` \| `"installation"` \| `"upgrade"`)[]; `type`: `"url"`; \} \| \{ `default?`: `string`; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `requiredFor?`: (`"save"` \| `"installation"` \| `"upgrade"`)[]; `type`: `"tel"`; \})[] | Schema as the developer defined it; may contain `dynamicList` fields. |
| `params`  | `RuntimeActionParams`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Runtime action params forwarded to each `dynamicList` factory.        |

## Returns

`Promise`\<[`ResolvedBusinessConfigSchema`](../type-aliases/ResolvedBusinessConfigSchema.md)\>

A new, fully resolved schema. The input is not mutated.

## Throws

If a factory returns data that do not
match the expected schema shape.

## Example

```ts
const schema: BusinessConfigSchema = [
  {
    name: "paymentMethod",
    type: "dynamicList",
    selectionMode: "single",
    options: async (params) => fetchPaymentMethods(params.SOME_API_KEY),
    default: (opts) => opts[0].value,
  },
];

const resolved = await resolveBusinessConfigSchema(schema, params);
```
