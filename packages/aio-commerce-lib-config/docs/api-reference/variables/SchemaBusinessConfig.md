# `SchemaBusinessConfig`

```ts
const SchemaBusinessConfig: ObjectSchema<{
  schema: OptionalSchema<SchemaWithPipe<readonly [ArraySchema<VariantSchema<"type", [VariantSchema<"selectionMode", [ObjectSchema<..., ...>, ObjectSchema<..., ...>], undefined>, VariantSchema<"selectionMode", [ObjectSchema<..., ...>, ObjectSchema<..., ...>], undefined>, ObjectSchema<{
     default: OptionalSchema<..., ...>;
     description: OptionalSchema<..., ...>;
     env: OptionalSchema<..., ...>;
     label: OptionalSchema<..., ...>;
     name: SchemaWithPipe<...>;
     requiredFor: OptionalSchema<..., ...>;
     type: LiteralSchema<..., ...>;
   }, undefined>], undefined>, "Expected an array of configuration fields">, MinLengthAction<(
     | {
     default: string;
     description?: string;
     env?: ...[];
     label?: string;
     name: string;
     options: {
        label: ...;
        value: ...;
     }[];
     requiredFor?: ...[];
     selectionMode: "single";
     type: "list";
   }
     | {
     default: string[];
     description?: string;
     env?: ...[];
     label?: string;
     name: string;
     options: {
        label: ...;
        value: ...;
     }[];
     requiredFor?: ...[];
     selectionMode: "multiple";
     type: "list";
   }
     | {
     default: string;
     description?: string;
     env?: ...[];
     label?: string;
     name: string;
     requiredFor?: ...[];
     type: "text";
   }
     | {
     default: boolean;
     description?: string;
     env?: ...[];
     label?: string;
     name: string;
     requiredFor?: ...[];
     type: "boolean";
   }
     | {
     default: SingleDefaultFactory;
     description?: string;
     env?: ...[];
     label?: string;
     name: string;
     options: OptionsFactory;
     requiredFor?: ...[];
     selectionMode: "single";
     type: "dynamicList";
   }
     | {
     default?: MultipleDefaultFactory;
     description?: string;
     env?: ...[];
     label?: string;
     name: string;
     options: OptionsFactory;
     requiredFor?: ...[];
     selectionMode: "multiple";
     type: "dynamicList";
   }
     | {
     default: "";
     description?: string;
     env?: ...[];
     label?: string;
     name: string;
     requiredFor?: ...[];
     type: "password";
   }
     | {
     default: string;
     description?: string;
     env?: ...[];
     label?: string;
     name: string;
     requiredFor?: ...[];
     type: "email";
   }
     | {
     default: string;
     description?: string;
     env?: ...[];
     label?: string;
     name: string;
     requiredFor?: ...[];
     type: "url";
   }
     | {
     default: string;
     description?: string;
     env?: ...[];
     label?: string;
     name: string;
     requiredFor?: ...[];
     type: "tel";
  })[], 1, "At least one configuration parameter is required">]>, readonly []>;
}, undefined>;
```

Defined in: [modules/schema/index.ts:21](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-config/source/modules/schema/index.ts#L21)

The schema used to validate the business configuration settings.
