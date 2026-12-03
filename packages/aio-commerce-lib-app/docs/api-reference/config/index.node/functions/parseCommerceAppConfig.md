# `parseCommerceAppConfig()`

```ts
function parseCommerceAppConfig(cwd?: string): Promise<{
  adminUi?: {
     acl?: {
        children?: {
           id: ...;
           label: ...;
        }[];
        id: string;
        label: string;
     }[];
     creditMemo?: {
        customAttributeGridColumns?: {
           columns: {
              aclProtected?: ...;
              align: ...;
              attribute_code: ...;
              filter?: ...;
              id: ...;
              label: ...;
           }[];
           description?: string;
           label?: string;
        };
        gridColumns?: {
           columns: {
              aclProtected?: ...;
              align: ...;
              id: ...;
              label: ...;
              type: ...;
           }[];
           description: string;
           label: string;
           runtimeAction: string;
        };
        viewButtons?: (
           | {
           aclProtected?: ...;
           confirm?: ...;
           description?: ...;
           id: ...;
           label: ...;
           level?: ...;
           notifications?: ...;
           runtimeAction: ...;
           sortOrder?: ...;
           timeout?: ...;
           type: ...;
         }
           | {
           aclProtected?: ...;
           confirm?: ...;
           description?: ...;
           id: ...;
           label: ...;
           level?: ...;
           notifications?: ...;
           path: ...;
           sandboxPermissions?: ...;
           sortOrder?: ...;
           title?: ...;
           type: ...;
        })[];
     };
     customer?: {
        gridColumns?: {
           columns: {
              aclProtected?: ...;
              align: ...;
              id: ...;
              label: ...;
              type: ...;
           }[];
           description: string;
           label: string;
           runtimeAction: string;
        };
        massActions?: (
           | {
           aclProtected?: ...;
           confirm?: ...;
           description?: ...;
           id: ...;
           label: ...;
           notifications?: ...;
           path: ...;
           sandboxPermissions?: ...;
           selectionLimit?: ...;
           title?: ...;
           type: ...;
         }
           | {
           aclProtected?: ...;
           confirm?: ...;
           description?: ...;
           id: ...;
           label: ...;
           notifications?: ...;
           runtimeAction: ...;
           selectionLimit?: ...;
           timeout?: ...;
           title?: ...;
           type: ...;
        })[];
     };
     invoice?: {
        gridColumns?: {
           columns: {
              aclProtected?: ...;
              align: ...;
              id: ...;
              label: ...;
              type: ...;
           }[];
           description: string;
           label: string;
           runtimeAction: string;
        };
        viewButtons?: (
           | {
           aclProtected?: ...;
           confirm?: ...;
           description?: ...;
           id: ...;
           label: ...;
           level?: ...;
           notifications?: ...;
           runtimeAction: ...;
           sortOrder?: ...;
           timeout?: ...;
           type: ...;
         }
           | {
           aclProtected?: ...;
           confirm?: ...;
           description?: ...;
           id: ...;
           label: ...;
           level?: ...;
           notifications?: ...;
           path: ...;
           sandboxPermissions?: ...;
           sortOrder?: ...;
           title?: ...;
           type: ...;
        })[];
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
        sandboxPermissions?: ("allow-downloads" | "allow-modals" | "allow-popups")[];
     };
     nativeUi?: {
        replacedPages: {
           path: string;
           sandboxPermissions?: ...[];
           target: "order.create" | "return.create";
           title: string;
        }[];
     };
     newsletter?: {
        gridColumns?: {
           columns: {
              aclProtected?: ...;
              align: ...;
              id: ...;
              label: ...;
              type: ...;
           }[];
           description: string;
           label: string;
           runtimeAction: string;
        };
     };
     order?: {
        gridColumns?: {
           columns: {
              aclProtected?: ...;
              align: ...;
              id: ...;
              label: ...;
              type: ...;
           }[];
           description: string;
           label: string;
           runtimeAction: string;
        };
        massActions?: (
           | {
           aclProtected?: ...;
           confirm?: ...;
           description?: ...;
           id: ...;
           label: ...;
           notifications?: ...;
           path: ...;
           sandboxPermissions?: ...;
           selectionLimit?: ...;
           title?: ...;
           type: ...;
         }
           | {
           aclProtected?: ...;
           confirm?: ...;
           description?: ...;
           id: ...;
           label: ...;
           notifications?: ...;
           runtimeAction: ...;
           selectionLimit?: ...;
           timeout?: ...;
           title?: ...;
           type: ...;
        })[];
        viewButtons?: (
           | {
           aclProtected?: ...;
           confirm?: ...;
           description?: ...;
           id: ...;
           label: ...;
           level?: ...;
           notifications?: ...;
           path: ...;
           sandboxPermissions?: ...;
           sortOrder?: ...;
           type: ...;
         }
           | {
           aclProtected?: ...;
           confirm?: ...;
           description?: ...;
           id: ...;
           label: ...;
           level?: ...;
           notifications?: ...;
           runtimeAction: ...;
           sortOrder?: ...;
           timeout?: ...;
           type: ...;
        })[];
     };
     product?: {
        gridColumns?: {
           columns: {
              aclProtected?: ...;
              align: ...;
              id: ...;
              label: ...;
              type: ...;
           }[];
           description: string;
           label: string;
           runtimeAction: string;
        };
        massActions?: (
           | {
           aclProtected?: ...;
           confirm?: ...;
           description?: ...;
           id: ...;
           label: ...;
           notifications?: ...;
           path: ...;
           sandboxPermissions?: ...;
           selectionLimit?: ...;
           title?: ...;
           type: ...;
         }
           | {
           aclProtected?: ...;
           confirm?: ...;
           description?: ...;
           id: ...;
           label: ...;
           notifications?: ...;
           runtimeAction: ...;
           selectionLimit?: ...;
           timeout?: ...;
           title?: ...;
           type: ...;
        })[];
     };
     rma?: {
        viewButtons?: (
           | {
           aclProtected?: ...;
           confirm?: ...;
           description?: ...;
           id: ...;
           label: ...;
           level?: ...;
           notifications?: ...;
           runtimeAction: ...;
           sortOrder?: ...;
           timeout?: ...;
           type: ...;
         }
           | {
           aclProtected?: ...;
           confirm?: ...;
           description?: ...;
           id: ...;
           label: ...;
           level?: ...;
           notifications?: ...;
           path: ...;
           sandboxPermissions?: ...;
           sortOrder?: ...;
           title?: ...;
           type: ...;
        })[];
     };
     shipment?: {
        gridColumns?: {
           columns: {
              aclProtected?: ...;
              align: ...;
              id: ...;
              label: ...;
              type: ...;
           }[];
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
        env?: (... | ...)[];
        label?: string;
        name: string;
        options: {
           label: string;
           value: string;
        }[];
        requiredFor?: (... | ... | ...)[];
        selectionMode: "single";
        type: "list";
      }
        | {
        default: string[];
        description?: string;
        env?: (... | ...)[];
        label?: string;
        name: string;
        options: {
           label: string;
           value: string;
        }[];
        requiredFor?: (... | ... | ...)[];
        selectionMode: "multiple";
        type: "list";
      }
        | {
        default: string;
        description?: string;
        env?: (... | ...)[];
        label?: string;
        name: string;
        requiredFor?: (... | ... | ...)[];
        type: "text";
      }
        | {
        default: boolean;
        description?: string;
        env?: (... | ...)[];
        label?: string;
        name: string;
        requiredFor?: (... | ... | ...)[];
        type: "boolean";
      }
        | {
        default: SingleDefaultFactory;
        description?: string;
        env?: (... | ...)[];
        label?: string;
        name: string;
        options: OptionsFactory;
        requiredFor?: (... | ... | ...)[];
        selectionMode: "single";
        type: "dynamicList";
      }
        | {
        default?: MultipleDefaultFactory;
        description?: string;
        env?: (... | ...)[];
        label?: string;
        name: string;
        options: OptionsFactory;
        requiredFor?: (... | ... | ...)[];
        selectionMode: "multiple";
        type: "dynamicList";
      }
        | {
        default: "";
        description?: string;
        env?: (... | ...)[];
        label?: string;
        name: string;
        requiredFor?: (... | ... | ...)[];
        type: "password";
      }
        | {
        default: string;
        description?: string;
        env?: (... | ...)[];
        label?: string;
        name: string;
        requiredFor?: (... | ... | ...)[];
        type: "email";
      }
        | {
        default: string;
        description?: string;
        env?: (... | ...)[];
        label?: string;
        name: string;
        requiredFor?: (... | ... | ...)[];
        type: "url";
      }
        | {
        default: string;
        description?: string;
        env?: (... | ...)[];
        label?: string;
        name: string;
        requiredFor?: (... | ... | ...)[];
        type: "tel";
     })[];
  };
  eventing?: {
     commerce?: {
        events: {
           description: string;
           destination?: ... | ...;
           env?: ... | ...;
           fields: ...[];
           force?: ... | ... | ...;
           hipaa_audit_required?: ... | ... | ...;
           label: string;
           name: string;
           priority?: ... | ... | ...;
           rules?: ... | ...;
           runtimeActions: ...[];
        }[];
        provider: {
           description: string;
           key?: string;
           label: string;
        };
     }[];
     external?: {
        events: {
           description: string;
           env?: ... | ...;
           hipaa_audit_required?: ... | ... | ...;
           label: string;
           name: string;
           runtimeActions: ...[];
        }[];
        provider: {
           description: string;
           key?: string;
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
     env?: ("paas" | "saas")[];
     label: string;
     requireAdobeAuth?: boolean;
     runtimeAction: string;
     webhook: {
        batch_name: string;
        batch_order?: number;
        fallback_error_message?: string;
        fields?: {
           name: ...;
           source?: ...;
        }[];
        headers?: {
           name: ...;
           value: ...;
        }[];
        hook_name: string;
        method: "POST" | "PUT" | "DELETE" | "GET";
        priority?: number;
        required?: boolean;
        rules?: {
           field: ...;
           operator: ...;
           value: ...;
        }[];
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
     env?: ("paas" | "saas")[];
     label: string;
     webhook: {
        batch_name: string;
        batch_order?: number;
        fallback_error_message?: string;
        fields?: {
           name: ...;
           source?: ...;
        }[];
        headers?: {
           name: ...;
           value: ...;
        }[];
        hook_name: string;
        method: "POST" | "PUT" | "DELETE" | "GET";
        priority?: number;
        required?: boolean;
        rules?: {
           field: ...;
           operator: ...;
           value: ...;
        }[];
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
}>;
```

Defined in: [aio-commerce-lib-app/source/config/lib/parser.ts:168](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-app/source/config/lib/parser.ts#L168)

Read the commerce app config file and parse its contents into its schema.

Supports multiple config file formats (see [resolveCommerceAppConfig](resolveCommerceAppConfig.md) for the list).
The config file must export a default export with the configuration object.

## Parameters

| Parameter | Type     | Description                   |
| --------- | -------- | ----------------------------- |
| `cwd?`    | `string` | The current working directory |

## Returns

`Promise`\<\{
`adminUi?`: \{
`acl?`: \{
`children?`: \{
`id`: ...;
`label`: ...;
\}[];
`id`: `string`;
`label`: `string`;
\}[];
`creditMemo?`: \{
`customAttributeGridColumns?`: \{
`columns`: \{
`aclProtected?`: ...;
`align`: ...;
`attribute_code`: ...;
`filter?`: ...;
`id`: ...;
`label`: ...;
\}[];
`description?`: `string`;
`label?`: `string`;
\};
`gridColumns?`: \{
`columns`: \{
`aclProtected?`: ...;
`align`: ...;
`id`: ...;
`label`: ...;
`type`: ...;
\}[];
`description`: `string`;
`label`: `string`;
`runtimeAction`: `string`;
\};
`viewButtons?`: (
\| \{
`aclProtected?`: ...;
`confirm?`: ...;
`description?`: ...;
`id`: ...;
`label`: ...;
`level?`: ...;
`notifications?`: ...;
`runtimeAction`: ...;
`sortOrder?`: ...;
`timeout?`: ...;
`type`: ...;
\}
\| \{
`aclProtected?`: ...;
`confirm?`: ...;
`description?`: ...;
`id`: ...;
`label`: ...;
`level?`: ...;
`notifications?`: ...;
`path`: ...;
`sandboxPermissions?`: ...;
`sortOrder?`: ...;
`title?`: ...;
`type`: ...;
\})[];
\};
`customer?`: \{
`gridColumns?`: \{
`columns`: \{
`aclProtected?`: ...;
`align`: ...;
`id`: ...;
`label`: ...;
`type`: ...;
\}[];
`description`: `string`;
`label`: `string`;
`runtimeAction`: `string`;
\};
`massActions?`: (
\| \{
`aclProtected?`: ...;
`confirm?`: ...;
`description?`: ...;
`id`: ...;
`label`: ...;
`notifications?`: ...;
`path`: ...;
`sandboxPermissions?`: ...;
`selectionLimit?`: ...;
`title?`: ...;
`type`: ...;
\}
\| \{
`aclProtected?`: ...;
`confirm?`: ...;
`description?`: ...;
`id`: ...;
`label`: ...;
`notifications?`: ...;
`runtimeAction`: ...;
`selectionLimit?`: ...;
`timeout?`: ...;
`title?`: ...;
`type`: ...;
\})[];
\};
`invoice?`: \{
`gridColumns?`: \{
`columns`: \{
`aclProtected?`: ...;
`align`: ...;
`id`: ...;
`label`: ...;
`type`: ...;
\}[];
`description`: `string`;
`label`: `string`;
`runtimeAction`: `string`;
\};
`viewButtons?`: (
\| \{
`aclProtected?`: ...;
`confirm?`: ...;
`description?`: ...;
`id`: ...;
`label`: ...;
`level?`: ...;
`notifications?`: ...;
`runtimeAction`: ...;
`sortOrder?`: ...;
`timeout?`: ...;
`type`: ...;
\}
\| \{
`aclProtected?`: ...;
`confirm?`: ...;
`description?`: ...;
`id`: ...;
`label`: ...;
`level?`: ...;
`notifications?`: ...;
`path`: ...;
`sandboxPermissions?`: ...;
`sortOrder?`: ...;
`title?`: ...;
`type`: ...;
\})[];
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
`sandboxPermissions?`: (`"allow-downloads"` \| `"allow-modals"` \| `"allow-popups"`)[];
\};
`nativeUi?`: \{
`replacedPages`: \{
`path`: `string`;
`sandboxPermissions?`: ...[];
`target`: `"order.create"` \| `"return.create"`;
`title`: `string`;
\}[];
\};
`newsletter?`: \{
`gridColumns?`: \{
`columns`: \{
`aclProtected?`: ...;
`align`: ...;
`id`: ...;
`label`: ...;
`type`: ...;
\}[];
`description`: `string`;
`label`: `string`;
`runtimeAction`: `string`;
\};
\};
`order?`: \{
`gridColumns?`: \{
`columns`: \{
`aclProtected?`: ...;
`align`: ...;
`id`: ...;
`label`: ...;
`type`: ...;
\}[];
`description`: `string`;
`label`: `string`;
`runtimeAction`: `string`;
\};
`massActions?`: (
\| \{
`aclProtected?`: ...;
`confirm?`: ...;
`description?`: ...;
`id`: ...;
`label`: ...;
`notifications?`: ...;
`path`: ...;
`sandboxPermissions?`: ...;
`selectionLimit?`: ...;
`title?`: ...;
`type`: ...;
\}
\| \{
`aclProtected?`: ...;
`confirm?`: ...;
`description?`: ...;
`id`: ...;
`label`: ...;
`notifications?`: ...;
`runtimeAction`: ...;
`selectionLimit?`: ...;
`timeout?`: ...;
`title?`: ...;
`type`: ...;
\})[];
`viewButtons?`: (
\| \{
`aclProtected?`: ...;
`confirm?`: ...;
`description?`: ...;
`id`: ...;
`label`: ...;
`level?`: ...;
`notifications?`: ...;
`path`: ...;
`sandboxPermissions?`: ...;
`sortOrder?`: ...;
`type`: ...;
\}
\| \{
`aclProtected?`: ...;
`confirm?`: ...;
`description?`: ...;
`id`: ...;
`label`: ...;
`level?`: ...;
`notifications?`: ...;
`runtimeAction`: ...;
`sortOrder?`: ...;
`timeout?`: ...;
`type`: ...;
\})[];
\};
`product?`: \{
`gridColumns?`: \{
`columns`: \{
`aclProtected?`: ...;
`align`: ...;
`id`: ...;
`label`: ...;
`type`: ...;
\}[];
`description`: `string`;
`label`: `string`;
`runtimeAction`: `string`;
\};
`massActions?`: (
\| \{
`aclProtected?`: ...;
`confirm?`: ...;
`description?`: ...;
`id`: ...;
`label`: ...;
`notifications?`: ...;
`path`: ...;
`sandboxPermissions?`: ...;
`selectionLimit?`: ...;
`title?`: ...;
`type`: ...;
\}
\| \{
`aclProtected?`: ...;
`confirm?`: ...;
`description?`: ...;
`id`: ...;
`label`: ...;
`notifications?`: ...;
`runtimeAction`: ...;
`selectionLimit?`: ...;
`timeout?`: ...;
`title?`: ...;
`type`: ...;
\})[];
\};
`rma?`: \{
`viewButtons?`: (
\| \{
`aclProtected?`: ...;
`confirm?`: ...;
`description?`: ...;
`id`: ...;
`label`: ...;
`level?`: ...;
`notifications?`: ...;
`runtimeAction`: ...;
`sortOrder?`: ...;
`timeout?`: ...;
`type`: ...;
\}
\| \{
`aclProtected?`: ...;
`confirm?`: ...;
`description?`: ...;
`id`: ...;
`label`: ...;
`level?`: ...;
`notifications?`: ...;
`path`: ...;
`sandboxPermissions?`: ...;
`sortOrder?`: ...;
`title?`: ...;
`type`: ...;
\})[];
\};
`shipment?`: \{
`gridColumns?`: \{
`columns`: \{
`aclProtected?`: ...;
`align`: ...;
`id`: ...;
`label`: ...;
`type`: ...;
\}[];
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
`env?`: (... \| ...)[];
`label?`: `string`;
`name`: `string`;
`options`: \{
`label`: `string`;
`value`: `string`;
\}[];
`requiredFor?`: (... \| ... \| ...)[];
`selectionMode`: `"single"`;
`type`: `"list"`;
\}
\| \{
`default`: `string`[];
`description?`: `string`;
`env?`: (... \| ...)[];
`label?`: `string`;
`name`: `string`;
`options`: \{
`label`: `string`;
`value`: `string`;
\}[];
`requiredFor?`: (... \| ... \| ...)[];
`selectionMode`: `"multiple"`;
`type`: `"list"`;
\}
\| \{
`default`: `string`;
`description?`: `string`;
`env?`: (... \| ...)[];
`label?`: `string`;
`name`: `string`;
`requiredFor?`: (... \| ... \| ...)[];
`type`: `"text"`;
\}
\| \{
`default`: `boolean`;
`description?`: `string`;
`env?`: (... \| ...)[];
`label?`: `string`;
`name`: `string`;
`requiredFor?`: (... \| ... \| ...)[];
`type`: `"boolean"`;
\}
\| \{
`default`: `SingleDefaultFactory`;
`description?`: `string`;
`env?`: (... \| ...)[];
`label?`: `string`;
`name`: `string`;
`options`: `OptionsFactory`;
`requiredFor?`: (... \| ... \| ...)[];
`selectionMode`: `"single"`;
`type`: `"dynamicList"`;
\}
\| \{
`default?`: `MultipleDefaultFactory`;
`description?`: `string`;
`env?`: (... \| ...)[];
`label?`: `string`;
`name`: `string`;
`options`: `OptionsFactory`;
`requiredFor?`: (... \| ... \| ...)[];
`selectionMode`: `"multiple"`;
`type`: `"dynamicList"`;
\}
\| \{
`default`: `""`;
`description?`: `string`;
`env?`: (... \| ...)[];
`label?`: `string`;
`name`: `string`;
`requiredFor?`: (... \| ... \| ...)[];
`type`: `"password"`;
\}
\| \{
`default`: `string`;
`description?`: `string`;
`env?`: (... \| ...)[];
`label?`: `string`;
`name`: `string`;
`requiredFor?`: (... \| ... \| ...)[];
`type`: `"email"`;
\}
\| \{
`default`: `string`;
`description?`: `string`;
`env?`: (... \| ...)[];
`label?`: `string`;
`name`: `string`;
`requiredFor?`: (... \| ... \| ...)[];
`type`: `"url"`;
\}
\| \{
`default`: `string`;
`description?`: `string`;
`env?`: (... \| ...)[];
`label?`: `string`;
`name`: `string`;
`requiredFor?`: (... \| ... \| ...)[];
`type`: `"tel"`;
\})[];
\};
`eventing?`: \{
`commerce?`: \{
`events`: \{
`description`: `string`;
`destination?`: ... \| ...;
`env?`: ... \| ...;
`fields`: ...[];
`force?`: ... \| ... \| ...;
`hipaa_audit_required?`: ... \| ... \| ...;
`label`: `string`;
`name`: `string`;
`priority?`: ... \| ... \| ...;
`rules?`: ... \| ...;
`runtimeActions`: ...[];
\}[];
`provider`: \{
`description`: `string`;
`key?`: `string`;
`label`: `string`;
\};
\}[];
`external?`: \{
`events`: \{
`description`: `string`;
`env?`: ... \| ...;
`hipaa_audit_required?`: ... \| ... \| ...;
`label`: `string`;
`name`: `string`;
`runtimeActions`: ...[];
\}[];
`provider`: \{
`description`: `string`;
`key?`: `string`;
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
`env?`: (`"paas"` \| `"saas"`)[];
`label`: `string`;
`requireAdobeAuth?`: `boolean`;
`runtimeAction`: `string`;
`webhook`: \{
`batch_name`: `string`;
`batch_order?`: `number`;
`fallback_error_message?`: `string`;
`fields?`: \{
`name`: ...;
`source?`: ...;
\}[];
`headers?`: \{
`name`: ...;
`value`: ...;
\}[];
`hook_name`: `string`;
`method`: `"POST"` \| `"PUT"` \| `"DELETE"` \| `"GET"`;
`priority?`: `number`;
`required?`: `boolean`;
`rules?`: \{
`field`: ...;
`operator`: ...;
`value`: ...;
\}[];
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
`env?`: (`"paas"` \| `"saas"`)[];
`label`: `string`;
`webhook`: \{
`batch_name`: `string`;
`batch_order?`: `number`;
`fallback_error_message?`: `string`;
`fields?`: \{
`name`: ...;
`source?`: ...;
\}[];
`headers?`: \{
`name`: ...;
`value`: ...;
\}[];
`hook_name`: `string`;
`method`: `"POST"` \| `"PUT"` \| `"DELETE"` \| `"GET"`;
`priority?`: `number`;
`required?`: `boolean`;
`rules?`: \{
`field`: ...;
`operator`: ...;
`value`: ...;
\}[];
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
\}\>

The validated and parsed config object

## Throws

If no config file is found, if the file doesn't export a default export, or if validation fails
