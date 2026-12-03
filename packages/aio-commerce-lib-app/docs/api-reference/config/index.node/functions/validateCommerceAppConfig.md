# `validateCommerceAppConfig()`

```ts
function validateCommerceAppConfig(config: unknown): {
  adminUi?: {
     acl?: {
        children?: {
           id: string;
           label: string;
        }[];
        id: string;
        label: string;
     }[];
     creditMemo?: {
        customAttributeGridColumns?: {
           columns: {
              aclProtected?: ... | ... | ...;
              align: ... | ... | ...;
              attribute_code: string;
              filter?: ... | ... | ...;
              id: string;
              label: string;
           }[];
           description?: string;
           label?: string;
        };
        gridColumns?: {
           columns: {
              aclProtected?: ... | ... | ...;
              align: ... | ... | ...;
              id: string;
              label: string;
              type: ... | ... | ... | ... | ... | ...;
           }[];
           description: string;
           label: string;
           runtimeAction: string;
        };
        viewButtons?: (
           | {
           aclProtected?: ... | ... | ...;
           confirm?: ... | ...;
           description?: ... | ...;
           id: string;
           label: string;
           level?: ... | ... | ... | ...;
           notifications?: ... | ...;
           runtimeAction: string;
           sortOrder?: ... | ...;
           timeout?: ... | ...;
           type: "worker";
         }
           | {
           aclProtected?: ... | ... | ...;
           confirm?: ... | ...;
           description?: ... | ...;
           id: string;
           label: string;
           level?: ... | ... | ... | ...;
           notifications?: ... | ...;
           path: string;
           sandboxPermissions?: ... | ...;
           sortOrder?: ... | ...;
           title?: ... | ...;
           type: "view";
        })[];
     };
     customer?: {
        gridColumns?: {
           columns: {
              aclProtected?: ... | ... | ...;
              align: ... | ... | ...;
              id: string;
              label: string;
              type: ... | ... | ... | ... | ... | ...;
           }[];
           description: string;
           label: string;
           runtimeAction: string;
        };
        massActions?: (
           | {
           aclProtected?: ... | ... | ...;
           confirm?: ... | ...;
           description?: ... | ...;
           id: string;
           label: string;
           notifications?: ... | ...;
           path: string;
           sandboxPermissions?: ... | ...;
           selectionLimit?: ... | ...;
           title?: ... | ...;
           type: "view";
         }
           | {
           aclProtected?: ... | ... | ...;
           confirm?: ... | ...;
           description?: ... | ...;
           id: string;
           label: string;
           notifications?: ... | ...;
           runtimeAction: string;
           selectionLimit?: ... | ...;
           timeout?: ... | ...;
           title?: ... | ...;
           type: "worker";
        })[];
     };
     invoice?: {
        gridColumns?: {
           columns: {
              aclProtected?: ... | ... | ...;
              align: ... | ... | ...;
              id: string;
              label: string;
              type: ... | ... | ... | ... | ... | ...;
           }[];
           description: string;
           label: string;
           runtimeAction: string;
        };
        viewButtons?: (
           | {
           aclProtected?: ... | ... | ...;
           confirm?: ... | ...;
           description?: ... | ...;
           id: string;
           label: string;
           level?: ... | ... | ... | ...;
           notifications?: ... | ...;
           runtimeAction: string;
           sortOrder?: ... | ...;
           timeout?: ... | ...;
           type: "worker";
         }
           | {
           aclProtected?: ... | ... | ...;
           confirm?: ... | ...;
           description?: ... | ...;
           id: string;
           label: string;
           level?: ... | ... | ... | ...;
           notifications?: ... | ...;
           path: string;
           sandboxPermissions?: ... | ...;
           sortOrder?: ... | ...;
           title?: ... | ...;
           type: "view";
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
           sandboxPermissions?: (... | ... | ...)[];
           target: "order.create" | "return.create";
           title: string;
        }[];
     };
     newsletter?: {
        gridColumns?: {
           columns: {
              aclProtected?: ... | ... | ...;
              align: ... | ... | ...;
              id: string;
              label: string;
              type: ... | ... | ... | ... | ... | ...;
           }[];
           description: string;
           label: string;
           runtimeAction: string;
        };
     };
     order?: {
        gridColumns?: {
           columns: {
              aclProtected?: ... | ... | ...;
              align: ... | ... | ...;
              id: string;
              label: string;
              type: ... | ... | ... | ... | ... | ...;
           }[];
           description: string;
           label: string;
           runtimeAction: string;
        };
        massActions?: (
           | {
           aclProtected?: ... | ... | ...;
           confirm?: ... | ...;
           description?: ... | ...;
           id: string;
           label: string;
           notifications?: ... | ...;
           path: string;
           sandboxPermissions?: ... | ...;
           selectionLimit?: ... | ...;
           title?: ... | ...;
           type: "view";
         }
           | {
           aclProtected?: ... | ... | ...;
           confirm?: ... | ...;
           description?: ... | ...;
           id: string;
           label: string;
           notifications?: ... | ...;
           runtimeAction: string;
           selectionLimit?: ... | ...;
           timeout?: ... | ...;
           title?: ... | ...;
           type: "worker";
        })[];
        viewButtons?: (
           | {
           aclProtected?: ... | ... | ...;
           confirm?: ... | ...;
           description?: ... | ...;
           id: string;
           label: string;
           level?: ... | ... | ... | ...;
           notifications?: ... | ...;
           path: string;
           sandboxPermissions?: ... | ...;
           sortOrder?: ... | ...;
           type: "view";
         }
           | {
           aclProtected?: ... | ... | ...;
           confirm?: ... | ...;
           description?: ... | ...;
           id: string;
           label: string;
           level?: ... | ... | ... | ...;
           notifications?: ... | ...;
           runtimeAction: string;
           sortOrder?: ... | ...;
           timeout?: ... | ...;
           type: "worker";
        })[];
     };
     product?: {
        gridColumns?: {
           columns: {
              aclProtected?: ... | ... | ...;
              align: ... | ... | ...;
              id: string;
              label: string;
              type: ... | ... | ... | ... | ... | ...;
           }[];
           description: string;
           label: string;
           runtimeAction: string;
        };
        massActions?: (
           | {
           aclProtected?: ... | ... | ...;
           confirm?: ... | ...;
           description?: ... | ...;
           id: string;
           label: string;
           notifications?: ... | ...;
           path: string;
           sandboxPermissions?: ... | ...;
           selectionLimit?: ... | ...;
           title?: ... | ...;
           type: "view";
         }
           | {
           aclProtected?: ... | ... | ...;
           confirm?: ... | ...;
           description?: ... | ...;
           id: string;
           label: string;
           notifications?: ... | ...;
           runtimeAction: string;
           selectionLimit?: ... | ...;
           timeout?: ... | ...;
           title?: ... | ...;
           type: "worker";
        })[];
     };
     rma?: {
        viewButtons?: (
           | {
           aclProtected?: ... | ... | ...;
           confirm?: ... | ...;
           description?: ... | ...;
           id: string;
           label: string;
           level?: ... | ... | ... | ...;
           notifications?: ... | ...;
           runtimeAction: string;
           sortOrder?: ... | ...;
           timeout?: ... | ...;
           type: "worker";
         }
           | {
           aclProtected?: ... | ... | ...;
           confirm?: ... | ...;
           description?: ... | ...;
           id: string;
           label: string;
           level?: ... | ... | ... | ...;
           notifications?: ... | ...;
           path: string;
           sandboxPermissions?: ... | ...;
           sortOrder?: ... | ...;
           title?: ... | ...;
           type: "view";
        })[];
     };
     shipment?: {
        gridColumns?: {
           columns: {
              aclProtected?: ... | ... | ...;
              align: ... | ... | ...;
              id: string;
              label: string;
              type: ... | ... | ... | ... | ... | ...;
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
        env?: ("paas" | "saas")[];
        label?: string;
        name: string;
        options: {
           label: string;
           value: string;
        }[];
        requiredFor?: ("upgrade" | "save" | "installation")[];
        selectionMode: "single";
        type: "list";
      }
        | {
        default: string[];
        description?: string;
        env?: ("paas" | "saas")[];
        label?: string;
        name: string;
        options: {
           label: string;
           value: string;
        }[];
        requiredFor?: ("upgrade" | "save" | "installation")[];
        selectionMode: "multiple";
        type: "list";
      }
        | {
        default: string;
        description?: string;
        env?: ("paas" | "saas")[];
        label?: string;
        name: string;
        requiredFor?: ("upgrade" | "save" | "installation")[];
        type: "text";
      }
        | {
        default: boolean;
        description?: string;
        env?: ("paas" | "saas")[];
        label?: string;
        name: string;
        requiredFor?: ("upgrade" | "save" | "installation")[];
        type: "boolean";
      }
        | {
        default: SingleDefaultFactory;
        description?: string;
        env?: ("paas" | "saas")[];
        label?: string;
        name: string;
        options: OptionsFactory;
        requiredFor?: ("upgrade" | "save" | "installation")[];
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
        requiredFor?: ("upgrade" | "save" | "installation")[];
        selectionMode: "multiple";
        type: "dynamicList";
      }
        | {
        default: "";
        description?: string;
        env?: ("paas" | "saas")[];
        label?: string;
        name: string;
        requiredFor?: ("upgrade" | "save" | "installation")[];
        type: "password";
      }
        | {
        default: string;
        description?: string;
        env?: ("paas" | "saas")[];
        label?: string;
        name: string;
        requiredFor?: ("upgrade" | "save" | "installation")[];
        type: "email";
      }
        | {
        default: string;
        description?: string;
        env?: ("paas" | "saas")[];
        label?: string;
        name: string;
        requiredFor?: ("upgrade" | "save" | "installation")[];
        type: "url";
      }
        | {
        default: string;
        description?: string;
        env?: ("paas" | "saas")[];
        label?: string;
        name: string;
        requiredFor?: ("upgrade" | "save" | "installation")[];
        type: "tel";
     })[];
  };
  eventing?: {
     commerce?: {
        events: {
           description: string;
           destination?: string;
           env?: ...[];
           fields: {
              name: ...;
              source?: ...;
           }[];
           force?: boolean;
           hipaa_audit_required?: boolean;
           label: string;
           name: string;
           priority?: boolean;
           rules?: ...[];
           runtimeActions: string[];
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
           env?: ...[];
           hipaa_audit_required?: boolean;
           label: string;
           name: string;
           runtimeActions: string[];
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
           name: string;
           source?: ... | ...;
        }[];
        headers?: {
           name: string;
           value: string;
        }[];
        hook_name: string;
        method: "POST" | "PUT" | "DELETE" | "GET";
        priority?: number;
        required?: boolean;
        rules?: {
           field: string;
           operator: string;
           value: string;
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
           name: string;
           source?: ... | ...;
        }[];
        headers?: {
           name: string;
           value: string;
        }[];
        hook_name: string;
        method: "POST" | "PUT" | "DELETE" | "GET";
        priority?: number;
        required?: boolean;
        rules?: {
           field: string;
           operator: string;
           value: string;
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
};
```

Defined in: [aio-commerce-lib-app/source/config/lib/validate.ts:57](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-app/source/config/lib/validate.ts#L57)

Validates a complete commerce app configuration object against the schema.

## Parameters

| Parameter | Type      | Description                           |
| --------- | --------- | ------------------------------------- |
| `config`  | `unknown` | The configuration object to validate. |

## Returns

\{
`adminUi?`: \{
`acl?`: \{
`children?`: \{
`id`: `string`;
`label`: `string`;
\}[];
`id`: `string`;
`label`: `string`;
\}[];
`creditMemo?`: \{
`customAttributeGridColumns?`: \{
`columns`: \{
`aclProtected?`: ... \| ... \| ...;
`align`: ... \| ... \| ...;
`attribute_code`: `string`;
`filter?`: ... \| ... \| ...;
`id`: `string`;
`label`: `string`;
\}[];
`description?`: `string`;
`label?`: `string`;
\};
`gridColumns?`: \{
`columns`: \{
`aclProtected?`: ... \| ... \| ...;
`align`: ... \| ... \| ...;
`id`: `string`;
`label`: `string`;
`type`: ... \| ... \| ... \| ... \| ... \| ...;
\}[];
`description`: `string`;
`label`: `string`;
`runtimeAction`: `string`;
\};
`viewButtons?`: (
\| \{
`aclProtected?`: ... \| ... \| ...;
`confirm?`: ... \| ...;
`description?`: ... \| ...;
`id`: `string`;
`label`: `string`;
`level?`: ... \| ... \| ... \| ...;
`notifications?`: ... \| ...;
`runtimeAction`: `string`;
`sortOrder?`: ... \| ...;
`timeout?`: ... \| ...;
`type`: `"worker"`;
\}
\| \{
`aclProtected?`: ... \| ... \| ...;
`confirm?`: ... \| ...;
`description?`: ... \| ...;
`id`: `string`;
`label`: `string`;
`level?`: ... \| ... \| ... \| ...;
`notifications?`: ... \| ...;
`path`: `string`;
`sandboxPermissions?`: ... \| ...;
`sortOrder?`: ... \| ...;
`title?`: ... \| ...;
`type`: `"view"`;
\})[];
\};
`customer?`: \{
`gridColumns?`: \{
`columns`: \{
`aclProtected?`: ... \| ... \| ...;
`align`: ... \| ... \| ...;
`id`: `string`;
`label`: `string`;
`type`: ... \| ... \| ... \| ... \| ... \| ...;
\}[];
`description`: `string`;
`label`: `string`;
`runtimeAction`: `string`;
\};
`massActions?`: (
\| \{
`aclProtected?`: ... \| ... \| ...;
`confirm?`: ... \| ...;
`description?`: ... \| ...;
`id`: `string`;
`label`: `string`;
`notifications?`: ... \| ...;
`path`: `string`;
`sandboxPermissions?`: ... \| ...;
`selectionLimit?`: ... \| ...;
`title?`: ... \| ...;
`type`: `"view"`;
\}
\| \{
`aclProtected?`: ... \| ... \| ...;
`confirm?`: ... \| ...;
`description?`: ... \| ...;
`id`: `string`;
`label`: `string`;
`notifications?`: ... \| ...;
`runtimeAction`: `string`;
`selectionLimit?`: ... \| ...;
`timeout?`: ... \| ...;
`title?`: ... \| ...;
`type`: `"worker"`;
\})[];
\};
`invoice?`: \{
`gridColumns?`: \{
`columns`: \{
`aclProtected?`: ... \| ... \| ...;
`align`: ... \| ... \| ...;
`id`: `string`;
`label`: `string`;
`type`: ... \| ... \| ... \| ... \| ... \| ...;
\}[];
`description`: `string`;
`label`: `string`;
`runtimeAction`: `string`;
\};
`viewButtons?`: (
\| \{
`aclProtected?`: ... \| ... \| ...;
`confirm?`: ... \| ...;
`description?`: ... \| ...;
`id`: `string`;
`label`: `string`;
`level?`: ... \| ... \| ... \| ...;
`notifications?`: ... \| ...;
`runtimeAction`: `string`;
`sortOrder?`: ... \| ...;
`timeout?`: ... \| ...;
`type`: `"worker"`;
\}
\| \{
`aclProtected?`: ... \| ... \| ...;
`confirm?`: ... \| ...;
`description?`: ... \| ...;
`id`: `string`;
`label`: `string`;
`level?`: ... \| ... \| ... \| ...;
`notifications?`: ... \| ...;
`path`: `string`;
`sandboxPermissions?`: ... \| ...;
`sortOrder?`: ... \| ...;
`title?`: ... \| ...;
`type`: `"view"`;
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
`sandboxPermissions?`: (... \| ... \| ...)[];
`target`: `"order.create"` \| `"return.create"`;
`title`: `string`;
\}[];
\};
`newsletter?`: \{
`gridColumns?`: \{
`columns`: \{
`aclProtected?`: ... \| ... \| ...;
`align`: ... \| ... \| ...;
`id`: `string`;
`label`: `string`;
`type`: ... \| ... \| ... \| ... \| ... \| ...;
\}[];
`description`: `string`;
`label`: `string`;
`runtimeAction`: `string`;
\};
\};
`order?`: \{
`gridColumns?`: \{
`columns`: \{
`aclProtected?`: ... \| ... \| ...;
`align`: ... \| ... \| ...;
`id`: `string`;
`label`: `string`;
`type`: ... \| ... \| ... \| ... \| ... \| ...;
\}[];
`description`: `string`;
`label`: `string`;
`runtimeAction`: `string`;
\};
`massActions?`: (
\| \{
`aclProtected?`: ... \| ... \| ...;
`confirm?`: ... \| ...;
`description?`: ... \| ...;
`id`: `string`;
`label`: `string`;
`notifications?`: ... \| ...;
`path`: `string`;
`sandboxPermissions?`: ... \| ...;
`selectionLimit?`: ... \| ...;
`title?`: ... \| ...;
`type`: `"view"`;
\}
\| \{
`aclProtected?`: ... \| ... \| ...;
`confirm?`: ... \| ...;
`description?`: ... \| ...;
`id`: `string`;
`label`: `string`;
`notifications?`: ... \| ...;
`runtimeAction`: `string`;
`selectionLimit?`: ... \| ...;
`timeout?`: ... \| ...;
`title?`: ... \| ...;
`type`: `"worker"`;
\})[];
`viewButtons?`: (
\| \{
`aclProtected?`: ... \| ... \| ...;
`confirm?`: ... \| ...;
`description?`: ... \| ...;
`id`: `string`;
`label`: `string`;
`level?`: ... \| ... \| ... \| ...;
`notifications?`: ... \| ...;
`path`: `string`;
`sandboxPermissions?`: ... \| ...;
`sortOrder?`: ... \| ...;
`type`: `"view"`;
\}
\| \{
`aclProtected?`: ... \| ... \| ...;
`confirm?`: ... \| ...;
`description?`: ... \| ...;
`id`: `string`;
`label`: `string`;
`level?`: ... \| ... \| ... \| ...;
`notifications?`: ... \| ...;
`runtimeAction`: `string`;
`sortOrder?`: ... \| ...;
`timeout?`: ... \| ...;
`type`: `"worker"`;
\})[];
\};
`product?`: \{
`gridColumns?`: \{
`columns`: \{
`aclProtected?`: ... \| ... \| ...;
`align`: ... \| ... \| ...;
`id`: `string`;
`label`: `string`;
`type`: ... \| ... \| ... \| ... \| ... \| ...;
\}[];
`description`: `string`;
`label`: `string`;
`runtimeAction`: `string`;
\};
`massActions?`: (
\| \{
`aclProtected?`: ... \| ... \| ...;
`confirm?`: ... \| ...;
`description?`: ... \| ...;
`id`: `string`;
`label`: `string`;
`notifications?`: ... \| ...;
`path`: `string`;
`sandboxPermissions?`: ... \| ...;
`selectionLimit?`: ... \| ...;
`title?`: ... \| ...;
`type`: `"view"`;
\}
\| \{
`aclProtected?`: ... \| ... \| ...;
`confirm?`: ... \| ...;
`description?`: ... \| ...;
`id`: `string`;
`label`: `string`;
`notifications?`: ... \| ...;
`runtimeAction`: `string`;
`selectionLimit?`: ... \| ...;
`timeout?`: ... \| ...;
`title?`: ... \| ...;
`type`: `"worker"`;
\})[];
\};
`rma?`: \{
`viewButtons?`: (
\| \{
`aclProtected?`: ... \| ... \| ...;
`confirm?`: ... \| ...;
`description?`: ... \| ...;
`id`: `string`;
`label`: `string`;
`level?`: ... \| ... \| ... \| ...;
`notifications?`: ... \| ...;
`runtimeAction`: `string`;
`sortOrder?`: ... \| ...;
`timeout?`: ... \| ...;
`type`: `"worker"`;
\}
\| \{
`aclProtected?`: ... \| ... \| ...;
`confirm?`: ... \| ...;
`description?`: ... \| ...;
`id`: `string`;
`label`: `string`;
`level?`: ... \| ... \| ... \| ...;
`notifications?`: ... \| ...;
`path`: `string`;
`sandboxPermissions?`: ... \| ...;
`sortOrder?`: ... \| ...;
`title?`: ... \| ...;
`type`: `"view"`;
\})[];
\};
`shipment?`: \{
`gridColumns?`: \{
`columns`: \{
`aclProtected?`: ... \| ... \| ...;
`align`: ... \| ... \| ...;
`id`: `string`;
`label`: `string`;
`type`: ... \| ... \| ... \| ... \| ... \| ...;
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
`env?`: (`"paas"` \| `"saas"`)[];
`label?`: `string`;
`name`: `string`;
`options`: \{
`label`: `string`;
`value`: `string`;
\}[];
`requiredFor?`: (`"upgrade"` \| `"save"` \| `"installation"`)[];
`selectionMode`: `"single"`;
`type`: `"list"`;
\}
\| \{
`default`: `string`[];
`description?`: `string`;
`env?`: (`"paas"` \| `"saas"`)[];
`label?`: `string`;
`name`: `string`;
`options`: \{
`label`: `string`;
`value`: `string`;
\}[];
`requiredFor?`: (`"upgrade"` \| `"save"` \| `"installation"`)[];
`selectionMode`: `"multiple"`;
`type`: `"list"`;
\}
\| \{
`default`: `string`;
`description?`: `string`;
`env?`: (`"paas"` \| `"saas"`)[];
`label?`: `string`;
`name`: `string`;
`requiredFor?`: (`"upgrade"` \| `"save"` \| `"installation"`)[];
`type`: `"text"`;
\}
\| \{
`default`: `boolean`;
`description?`: `string`;
`env?`: (`"paas"` \| `"saas"`)[];
`label?`: `string`;
`name`: `string`;
`requiredFor?`: (`"upgrade"` \| `"save"` \| `"installation"`)[];
`type`: `"boolean"`;
\}
\| \{
`default`: `SingleDefaultFactory`;
`description?`: `string`;
`env?`: (`"paas"` \| `"saas"`)[];
`label?`: `string`;
`name`: `string`;
`options`: `OptionsFactory`;
`requiredFor?`: (`"upgrade"` \| `"save"` \| `"installation"`)[];
`selectionMode`: `"single"`;
`type`: `"dynamicList"`;
\}
\| \{
`default?`: `MultipleDefaultFactory`;
`description?`: `string`;
`env?`: (`"paas"` \| `"saas"`)[];
`label?`: `string`;
`name`: `string`;
`options`: `OptionsFactory`;
`requiredFor?`: (`"upgrade"` \| `"save"` \| `"installation"`)[];
`selectionMode`: `"multiple"`;
`type`: `"dynamicList"`;
\}
\| \{
`default`: `""`;
`description?`: `string`;
`env?`: (`"paas"` \| `"saas"`)[];
`label?`: `string`;
`name`: `string`;
`requiredFor?`: (`"upgrade"` \| `"save"` \| `"installation"`)[];
`type`: `"password"`;
\}
\| \{
`default`: `string`;
`description?`: `string`;
`env?`: (`"paas"` \| `"saas"`)[];
`label?`: `string`;
`name`: `string`;
`requiredFor?`: (`"upgrade"` \| `"save"` \| `"installation"`)[];
`type`: `"email"`;
\}
\| \{
`default`: `string`;
`description?`: `string`;
`env?`: (`"paas"` \| `"saas"`)[];
`label?`: `string`;
`name`: `string`;
`requiredFor?`: (`"upgrade"` \| `"save"` \| `"installation"`)[];
`type`: `"url"`;
\}
\| \{
`default`: `string`;
`description?`: `string`;
`env?`: (`"paas"` \| `"saas"`)[];
`label?`: `string`;
`name`: `string`;
`requiredFor?`: (`"upgrade"` \| `"save"` \| `"installation"`)[];
`type`: `"tel"`;
\})[];
\};
`eventing?`: \{
`commerce?`: \{
`events`: \{
`description`: `string`;
`destination?`: `string`;
`env?`: ...[];
`fields`: \{
`name`: ...;
`source?`: ...;
\}[];
`force?`: `boolean`;
`hipaa_audit_required?`: `boolean`;
`label`: `string`;
`name`: `string`;
`priority?`: `boolean`;
`rules?`: ...[];
`runtimeActions`: `string`[];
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
`env?`: ...[];
`hipaa_audit_required?`: `boolean`;
`label`: `string`;
`name`: `string`;
`runtimeActions`: `string`[];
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
`name`: `string`;
`source?`: ... \| ...;
\}[];
`headers?`: \{
`name`: `string`;
`value`: `string`;
\}[];
`hook_name`: `string`;
`method`: `"POST"` \| `"PUT"` \| `"DELETE"` \| `"GET"`;
`priority?`: `number`;
`required?`: `boolean`;
`rules?`: \{
`field`: `string`;
`operator`: `string`;
`value`: `string`;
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
`name`: `string`;
`source?`: ... \| ...;
\}[];
`headers?`: \{
`name`: `string`;
`value`: `string`;
\}[];
`hook_name`: `string`;
`method`: `"POST"` \| `"PUT"` \| `"DELETE"` \| `"GET"`;
`priority?`: `number`;
`required?`: `boolean`;
`rules?`: \{
`field`: `string`;
`operator`: `string`;
`value`: `string`;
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
\}

The validated and typed configuration output model.

## Throws

If the configuration is invalid, with
detailed validation issues included.

## Example

```typescript
const config = {
  businessConfiguration: {
    // ... configuration data
  }
};

try {
  const validatedConfig = validateCommerceAppConfig(config);
  // Use validatedConfig safely
} catch (error) {
  if (error instanceof CommerceSdkValidationError) {
    console.error('Validation failed:', error.display());
  }
}
```
