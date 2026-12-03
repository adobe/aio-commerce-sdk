# `validateCommerceAppConfigDomain()`

```ts
function validateCommerceAppConfigDomain<T extends 
  | "metadata"
  | "installation"
  | "adminUi"
  | "businessConfig"
  | "eventing"
  | "webhooks"
  | "businessConfig.schema"
  | "eventing.commerce"
  | "eventing.external"
  | "installation.customInstallationSteps">(config: unknown, domain: T): NonNullable<Get<{
  adminUi?: {
     acl?: {
        children?: ...[];
        id: string;
        label: string;
     }[];
     creditMemo?: {
        customAttributeGridColumns?: {
           columns: ...[];
           description?: ... | ...;
           label?: ... | ...;
        };
        gridColumns?: {
           columns: ...[];
           description: string;
           label: string;
           runtimeAction: string;
        };
        viewButtons?: (... | ...)[];
     };
     customer?: {
        gridColumns?: {
           columns: ...[];
           description: string;
           label: string;
           runtimeAction: string;
        };
        massActions?: (... | ...)[];
     };
     invoice?: {
        gridColumns?: {
           columns: ...[];
           description: string;
           label: string;
           runtimeAction: string;
        };
        viewButtons?: (... | ...)[];
     };
     menu?: {
        aclProtected?: boolean;
        description: string;
        id: string;
        label: string;
        pageTitle?: string;
        parentMenu?:   | "sales"
           | "catalog"
           | "customers"
           | "marketing"
           | "content"
           | "reports"
           | "stores"
           | "system";
        sandboxPermissions?: (... | ... | ...)[];
     };
     nativeUi?: {
        replacedPages: {
           path: string;
           sandboxPermissions?: ... | ...;
           target: ... | ...;
           title: string;
        }[];
     };
     newsletter?: {
        gridColumns?: {
           columns: ...[];
           description: string;
           label: string;
           runtimeAction: string;
        };
     };
     order?: {
        gridColumns?: {
           columns: ...[];
           description: string;
           label: string;
           runtimeAction: string;
        };
        massActions?: (... | ...)[];
        viewButtons?: (... | ...)[];
     };
     product?: {
        gridColumns?: {
           columns: ...[];
           description: string;
           label: string;
           runtimeAction: string;
        };
        massActions?: (... | ...)[];
     };
     rma?: {
        viewButtons?: (... | ...)[];
     };
     shipment?: {
        gridColumns?: {
           columns: ...[];
           description: string;
           label: string;
           runtimeAction: string;
        };
     };
  };
  businessConfig?: {
     schema: (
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
     })[];
  };
  eventing?: {
     commerce?: {
        events: {
           description: ...;
           destination?: ...;
           env?: ...;
           fields: ...;
           force?: ...;
           hipaa_audit_required?: ...;
           label: ...;
           name: ...;
           priority?: ...;
           rules?: ...;
           runtimeActions: ...;
        }[];
        provider: {
           description: string;
           key?: ... | ...;
           label: string;
        };
     }[];
     external?: {
        events: {
           description: ...;
           env?: ...;
           hipaa_audit_required?: ...;
           label: ...;
           name: ...;
           runtimeActions: ...;
        }[];
        provider: {
           description: string;
           key?: ... | ...;
           label: string;
        };
     }[];
  };
  installation?: {
     customInstallationSteps?: {
        description: string;
        name: string;
        script: string;
     }[];
     messages?: {
        postInstallation?: string;
        preInstallation?: string;
     };
  };
  metadata: {
     description: string;
     displayName: string;
     id: string;
     upgradeMode: "auto" | "manual";
     version: string;
  };
  webhooks?: (
     | {
     category?: "validation" | "append" | "modification";
     description: string;
     env?: (... | ...)[];
     label: string;
     requireAdobeAuth?: boolean;
     runtimeAction: string;
     webhook: {
        batch_name: string;
        batch_order?: number;
        fallback_error_message?: string;
        fields?: ...[];
        headers?: ...[];
        hook_name: string;
        method: "POST" | "PUT" | "DELETE" | "GET";
        priority?: number;
        required?: boolean;
        rules?: ...[];
        soft_timeout?: number;
        timeout?: number;
        ttl?: number;
        webhook_method: string;
        webhook_type: "before" | "after";
     };
   }
     | {
     category?: "validation" | "append" | "modification";
     description: string;
     env?: (... | ...)[];
     label: string;
     webhook: {
        batch_name: string;
        batch_order?: number;
        fallback_error_message?: string;
        fields?: ...[];
        headers?: ...[];
        hook_name: string;
        method: "POST" | "PUT" | "DELETE" | "GET";
        priority?: number;
        required?: boolean;
        rules?: ...[];
        soft_timeout?: number;
        timeout?: number;
        ttl?: number;
        url: string;
        webhook_method: string;
        webhook_type: "before" | "after";
     };
  })[];
} & {
[key: string]: unknown;
}, T>>;
```

Defined in: [aio-commerce-lib-app/source/config/lib/validate.ts:140](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-app/source/config/lib/validate.ts#L140)

Validates a specific domain configuration within the commerce app config.

This function validates only a specific domain's configuration rather than
the entire commerce app configuration object. It first validates that the
domain name is valid, then validates the configuration data against the
schema for that specific domain.

## Type Parameters

| Type Parameter                                                                                                                                                                                                                                                                  | Description                                                |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| <a id="type-parameter-t"></a> `T` _extends_ \| `"metadata"` \| `"installation"` \| `"adminUi"` \| `"businessConfig"` \| `"eventing"` \| `"webhooks"` \| `"businessConfig.schema"` \| `"eventing.commerce"` \| `"eventing.external"` \| `"installation.customInstallationSteps"` | The type of the domain, constrained to valid domain names. |

## Parameters

| Parameter | Type      | Description                                                         |
| --------- | --------- | ------------------------------------------------------------------- |
| `config`  | `unknown` | The domain configuration object to validate.                        |
| `domain`  | `T`       | The name of the domain to validate (e.g., 'businessConfiguration'). |

## Returns

`NonNullable`\<`Get`\<\{
`adminUi?`: \{
`acl?`: \{
`children?`: ...[];
`id`: `string`;
`label`: `string`;
\}[];
`creditMemo?`: \{
`customAttributeGridColumns?`: \{
`columns`: ...[];
`description?`: ... \| ...;
`label?`: ... \| ...;
\};
`gridColumns?`: \{
`columns`: ...[];
`description`: `string`;
`label`: `string`;
`runtimeAction`: `string`;
\};
`viewButtons?`: (... \| ...)[];
\};
`customer?`: \{
`gridColumns?`: \{
`columns`: ...[];
`description`: `string`;
`label`: `string`;
`runtimeAction`: `string`;
\};
`massActions?`: (... \| ...)[];
\};
`invoice?`: \{
`gridColumns?`: \{
`columns`: ...[];
`description`: `string`;
`label`: `string`;
`runtimeAction`: `string`;
\};
`viewButtons?`: (... \| ...)[];
\};
`menu?`: \{
`aclProtected?`: `boolean`;
`description`: `string`;
`id`: `string`;
`label`: `string`;
`pageTitle?`: `string`;
`parentMenu?`: \| `"sales"`
\| `"catalog"`
\| `"customers"`
\| `"marketing"`
\| `"content"`
\| `"reports"`
\| `"stores"`
\| `"system"`;
`sandboxPermissions?`: (... \| ... \| ...)[];
\};
`nativeUi?`: \{
`replacedPages`: \{
`path`: `string`;
`sandboxPermissions?`: ... \| ...;
`target`: ... \| ...;
`title`: `string`;
\}[];
\};
`newsletter?`: \{
`gridColumns?`: \{
`columns`: ...[];
`description`: `string`;
`label`: `string`;
`runtimeAction`: `string`;
\};
\};
`order?`: \{
`gridColumns?`: \{
`columns`: ...[];
`description`: `string`;
`label`: `string`;
`runtimeAction`: `string`;
\};
`massActions?`: (... \| ...)[];
`viewButtons?`: (... \| ...)[];
\};
`product?`: \{
`gridColumns?`: \{
`columns`: ...[];
`description`: `string`;
`label`: `string`;
`runtimeAction`: `string`;
\};
`massActions?`: (... \| ...)[];
\};
`rma?`: \{
`viewButtons?`: (... \| ...)[];
\};
`shipment?`: \{
`gridColumns?`: \{
`columns`: ...[];
`description`: `string`;
`label`: `string`;
`runtimeAction`: `string`;
\};
\};
\};
`businessConfig?`: \{
`schema`: (
\| \{
`default`: `string`;
`description?`: `string`;
`env?`: ...[];
`label?`: `string`;
`name`: `string`;
`options`: \{
`label`: ...;
`value`: ...;
\}[];
`requiredFor?`: ...[];
`selectionMode`: `"single"`;
`type`: `"list"`;
\}
\| \{
`default`: `string`[];
`description?`: `string`;
`env?`: ...[];
`label?`: `string`;
`name`: `string`;
`options`: \{
`label`: ...;
`value`: ...;
\}[];
`requiredFor?`: ...[];
`selectionMode`: `"multiple"`;
`type`: `"list"`;
\}
\| \{
`default`: `string`;
`description?`: `string`;
`env?`: ...[];
`label?`: `string`;
`name`: `string`;
`requiredFor?`: ...[];
`type`: `"text"`;
\}
\| \{
`default`: `boolean`;
`description?`: `string`;
`env?`: ...[];
`label?`: `string`;
`name`: `string`;
`requiredFor?`: ...[];
`type`: `"boolean"`;
\}
\| \{
`default`: `SingleDefaultFactory`;
`description?`: `string`;
`env?`: ...[];
`label?`: `string`;
`name`: `string`;
`options`: `OptionsFactory`;
`requiredFor?`: ...[];
`selectionMode`: `"single"`;
`type`: `"dynamicList"`;
\}
\| \{
`default?`: `MultipleDefaultFactory`;
`description?`: `string`;
`env?`: ...[];
`label?`: `string`;
`name`: `string`;
`options`: `OptionsFactory`;
`requiredFor?`: ...[];
`selectionMode`: `"multiple"`;
`type`: `"dynamicList"`;
\}
\| \{
`default`: `""`;
`description?`: `string`;
`env?`: ...[];
`label?`: `string`;
`name`: `string`;
`requiredFor?`: ...[];
`type`: `"password"`;
\}
\| \{
`default`: `string`;
`description?`: `string`;
`env?`: ...[];
`label?`: `string`;
`name`: `string`;
`requiredFor?`: ...[];
`type`: `"email"`;
\}
\| \{
`default`: `string`;
`description?`: `string`;
`env?`: ...[];
`label?`: `string`;
`name`: `string`;
`requiredFor?`: ...[];
`type`: `"url"`;
\}
\| \{
`default`: `string`;
`description?`: `string`;
`env?`: ...[];
`label?`: `string`;
`name`: `string`;
`requiredFor?`: ...[];
`type`: `"tel"`;
\})[];
\};
`eventing?`: \{
`commerce?`: \{
`events`: \{
`description`: ...;
`destination?`: ...;
`env?`: ...;
`fields`: ...;
`force?`: ...;
`hipaa_audit_required?`: ...;
`label`: ...;
`name`: ...;
`priority?`: ...;
`rules?`: ...;
`runtimeActions`: ...;
\}[];
`provider`: \{
`description`: `string`;
`key?`: ... \| ...;
`label`: `string`;
\};
\}[];
`external?`: \{
`events`: \{
`description`: ...;
`env?`: ...;
`hipaa_audit_required?`: ...;
`label`: ...;
`name`: ...;
`runtimeActions`: ...;
\}[];
`provider`: \{
`description`: `string`;
`key?`: ... \| ...;
`label`: `string`;
\};
\}[];
\};
`installation?`: \{
`customInstallationSteps?`: \{
`description`: `string`;
`name`: `string`;
`script`: `string`;
\}[];
`messages?`: \{
`postInstallation?`: `string`;
`preInstallation?`: `string`;
\};
\};
`metadata`: \{
`description`: `string`;
`displayName`: `string`;
`id`: `string`;
`upgradeMode`: `"auto"` \| `"manual"`;
`version`: `string`;
\};
`webhooks?`: (
\| \{
`category?`: `"validation"` \| `"append"` \| `"modification"`;
`description`: `string`;
`env?`: (... \| ...)[];
`label`: `string`;
`requireAdobeAuth?`: `boolean`;
`runtimeAction`: `string`;
`webhook`: \{
`batch_name`: `string`;
`batch_order?`: `number`;
`fallback_error_message?`: `string`;
`fields?`: ...[];
`headers?`: ...[];
`hook_name`: `string`;
`method`: `"POST"` \| `"PUT"` \| `"DELETE"` \| `"GET"`;
`priority?`: `number`;
`required?`: `boolean`;
`rules?`: ...[];
`soft_timeout?`: `number`;
`timeout?`: `number`;
`ttl?`: `number`;
`webhook_method`: `string`;
`webhook_type`: `"before"` \| `"after"`;
\};
\}
\| \{
`category?`: `"validation"` \| `"append"` \| `"modification"`;
`description`: `string`;
`env?`: (... \| ...)[];
`label`: `string`;
`webhook`: \{
`batch_name`: `string`;
`batch_order?`: `number`;
`fallback_error_message?`: `string`;
`fields?`: ...[];
`headers?`: ...[];
`hook_name`: `string`;
`method`: `"POST"` \| `"PUT"` \| `"DELETE"` \| `"GET"`;
`priority?`: `number`;
`required?`: `boolean`;
`rules?`: ...[];
`soft_timeout?`: `number`;
`timeout?`: `number`;
`ttl?`: `number`;
`url`: `string`;
`webhook_method`: `string`;
`webhook_type`: `"before"` \| `"after"`;
\};
\})[];
\} & \{
\[`key`: `string`\]: `unknown`;
\}, `T`\>\>

The validated and typed configuration for the specified domain.

## Throws

If the domain name is invalid or if the
configuration doesn't match the domain's schema.

## Example

```typescript
const businessConfig = {
  fields: [
    {
      name: 'category',
      type: 'dropdown',
      // ... field configuration
    }
  ]
};

try {
  const validatedConfig = validateCommerceAppConfigDomain(
    businessConfig,
    'businessConfig'
  );
  // Use validatedConfig safely
} catch (error) {
  if (error instanceof CommerceSdkValidationError) {
    console.error('Domain validation failed:', error.issues);
  }
}
```
