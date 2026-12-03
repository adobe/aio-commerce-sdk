# `initialize()`

## Call Signature

```ts
function initialize(options: InitializeOptions): InitializeResult;
```

Defined in: [config-manager.ts:171](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/config-manager.ts#L171)

Initializes the configuration library so that it works as expected.

The schema is stored in global memory. If a schema is provided, it will be set.
If no schema is provided, initialization will succeed only if a schema was previously set globally.

### Parameters

| Parameter | Type                                                        | Description                                         |
| --------- | ----------------------------------------------------------- | --------------------------------------------------- |
| `options` | [`InitializeOptions`](../type-aliases/InitializeOptions.md) | Options for initializing the configuration library. |

### Returns

[`InitializeResult`](../type-aliases/InitializeResult.md)

## Call Signature

```ts
function initialize(options: InitializeBaseOptions & {
  params: RuntimeActionParams;
  schema: (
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
  })[];
}): Promise<InitializeResult>;
```

Defined in: [config-manager.ts:172](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/config-manager.ts#L172)

Initializes the configuration library so that it works as expected.

The schema is stored in global memory. If a schema is provided, it will be set.
If no schema is provided, initialization will succeed only if a schema was previously set globally.

### Parameters

| Parameter | Type                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Description                                         |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| `options` | `InitializeBaseOptions` & \{ `params`: `RuntimeActionParams`; `schema`: ( \| \{ `default`: `string`; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `options`: \{ `label`: `string`; `value`: `string`; \}[]; `requiredFor?`: (`"save"` \| `"installation"` \| `"upgrade"`)[]; `selectionMode`: `"single"`; `type`: `"list"`; \} \| \{ `default?`: `string`[]; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `options`: \{ `label`: `string`; `value`: `string`; \}[]; `requiredFor?`: (`"save"` \| `"installation"` \| `"upgrade"`)[]; `selectionMode`: `"multiple"`; `type`: `"list"`; \} \| \{ `default?`: `string`; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `requiredFor?`: (`"save"` \| `"installation"` \| `"upgrade"`)[]; `type`: `"text"`; \} \| \{ `default?`: `boolean`; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `requiredFor?`: (`"save"` \| `"installation"` \| `"upgrade"`)[]; `type`: `"boolean"`; \} \| \{ `default`: `SingleDefaultFactory`; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `options`: `OptionsFactory`; `requiredFor?`: (`"save"` \| `"installation"` \| `"upgrade"`)[]; `selectionMode`: `"single"`; `type`: `"dynamicList"`; \} \| \{ `default?`: `MultipleDefaultFactory`; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `options`: `OptionsFactory`; `requiredFor?`: (`"save"` \| `"installation"` \| `"upgrade"`)[]; `selectionMode`: `"multiple"`; `type`: `"dynamicList"`; \} \| \{ `default?`: `""`; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `requiredFor?`: (`"save"` \| `"installation"` \| `"upgrade"`)[]; `type`: `"password"`; \} \| \{ `default?`: `string`; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `requiredFor?`: (`"save"` \| `"installation"` \| `"upgrade"`)[]; `type`: `"email"`; \} \| \{ `default?`: `string`; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `requiredFor?`: (`"save"` \| `"installation"` \| `"upgrade"`)[]; `type`: `"url"`; \} \| \{ `default?`: `string`; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `requiredFor?`: (`"save"` \| `"installation"` \| `"upgrade"`)[]; `type`: `"tel"`; \})[]; \} | Options for initializing the configuration library. |

### Returns

`Promise`\<[`InitializeResult`](../type-aliases/InitializeResult.md)\>
