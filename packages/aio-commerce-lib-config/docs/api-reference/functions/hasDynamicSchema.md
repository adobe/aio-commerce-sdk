# `hasDynamicSchema()`

```ts
function hasDynamicSchema(schema: (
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
})[]): boolean;
```

Defined in: [modules/schema/utils.ts:73](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/modules/schema/utils.ts#L73)

Whether a business configuration schema contains any `dynamicList` fields
that need runtime resolution before use.

## Parameters

| Parameter | Type                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Description            |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| `schema`  | ( \| \{ `default`: `string`; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `options`: \{ `label`: `string`; `value`: `string`; \}[]; `requiredFor?`: (`"save"` \| `"installation"` \| `"upgrade"`)[]; `selectionMode`: `"single"`; `type`: `"list"`; \} \| \{ `default?`: `string`[]; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `options`: \{ `label`: `string`; `value`: `string`; \}[]; `requiredFor?`: (`"save"` \| `"installation"` \| `"upgrade"`)[]; `selectionMode`: `"multiple"`; `type`: `"list"`; \} \| \{ `default?`: `string`; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `requiredFor?`: (`"save"` \| `"installation"` \| `"upgrade"`)[]; `type`: `"text"`; \} \| \{ `default?`: `boolean`; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `requiredFor?`: (`"save"` \| `"installation"` \| `"upgrade"`)[]; `type`: `"boolean"`; \} \| \{ `default`: `SingleDefaultFactory`; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `options`: `OptionsFactory`; `requiredFor?`: (`"save"` \| `"installation"` \| `"upgrade"`)[]; `selectionMode`: `"single"`; `type`: `"dynamicList"`; \} \| \{ `default?`: `MultipleDefaultFactory`; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `options`: `OptionsFactory`; `requiredFor?`: (`"save"` \| `"installation"` \| `"upgrade"`)[]; `selectionMode`: `"multiple"`; `type`: `"dynamicList"`; \} \| \{ `default?`: `""`; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `requiredFor?`: (`"save"` \| `"installation"` \| `"upgrade"`)[]; `type`: `"password"`; \} \| \{ `default?`: `string`; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `requiredFor?`: (`"save"` \| `"installation"` \| `"upgrade"`)[]; `type`: `"email"`; \} \| \{ `default?`: `string`; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `requiredFor?`: (`"save"` \| `"installation"` \| `"upgrade"`)[]; `type`: `"url"`; \} \| \{ `default?`: `string`; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `requiredFor?`: (`"save"` \| `"installation"` \| `"upgrade"`)[]; `type`: `"tel"`; \})[] | The schema to inspect. |

## Returns

`boolean`
