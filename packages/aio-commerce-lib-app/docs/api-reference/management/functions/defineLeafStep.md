# `defineLeafStep()`

```ts
function defineLeafStep<TName extends string, TConfig extends {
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
}, TStepCtx extends Record<string, unknown> = Record<string, unknown>, TOutput = unknown, TPlan extends DomainPlan = DomainPlan, TSnapshotData extends WorkflowData = WorkflowData>(options: LeafStepOptions<TName, TConfig, TStepCtx, TOutput, TPlan, TSnapshotData>): {
  apply:   | ((plan: TPlan, context: ApplyContext<TStepCtx, TConfig, TSnapshotData>) => Promise<ApplyResult<TSnapshotData>>)
     | undefined;
  install: (config: TConfig, context: ExecutionContext<TStepCtx>) => TOutput | Promise<TOutput>;
  isConfigured:   | ((config: {
     adminUi?: {
        acl?: {
           children?: ... | ...;
           id: string;
           label: string;
        }[];
        creditMemo?: {
           customAttributeGridColumns?: {
              columns: ...;
              description?: ...;
              label?: ...;
           };
           gridColumns?: {
              columns: ...;
              description: ...;
              label: ...;
              runtimeAction: ...;
           };
           viewButtons?: ...[];
        };
        customer?: {
           gridColumns?: {
              columns: ...;
              description: ...;
              label: ...;
              runtimeAction: ...;
           };
           massActions?: ...[];
        };
        invoice?: {
           gridColumns?: {
              columns: ...;
              description: ...;
              label: ...;
              runtimeAction: ...;
           };
           viewButtons?: ...[];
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
           sandboxPermissions?: ...[];
        };
        nativeUi?: {
           replacedPages: {
              path: ...;
              sandboxPermissions?: ...;
              target: ...;
              title: ...;
           }[];
        };
        newsletter?: {
           gridColumns?: {
              columns: ...;
              description: ...;
              label: ...;
              runtimeAction: ...;
           };
        };
        order?: {
           gridColumns?: {
              columns: ...;
              description: ...;
              label: ...;
              runtimeAction: ...;
           };
           massActions?: ...[];
           viewButtons?: ...[];
        };
        product?: {
           gridColumns?: {
              columns: ...;
              description: ...;
              label: ...;
              runtimeAction: ...;
           };
           massActions?: ...[];
        };
        rma?: {
           viewButtons?: ...[];
        };
        shipment?: {
           gridColumns?: {
              columns: ...;
              description: ...;
              label: ...;
              runtimeAction: ...;
           };
        };
     };
     businessConfig?: {
        schema: (
           | {
           default: string;
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           options: ...[];
           requiredFor?: ... | ...;
           selectionMode: "single";
           type: "list";
         }
           | {
           default: ...[];
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           options: ...[];
           requiredFor?: ... | ...;
           selectionMode: "multiple";
           type: "list";
         }
           | {
           default: string;
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           requiredFor?: ... | ...;
           type: "text";
         }
           | {
           default: boolean;
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           requiredFor?: ... | ...;
           type: "boolean";
         }
           | {
           default: SingleDefaultFactory;
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           options: OptionsFactory;
           requiredFor?: ... | ...;
           selectionMode: "single";
           type: "dynamicList";
         }
           | {
           default?: ... | ...;
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           options: OptionsFactory;
           requiredFor?: ... | ...;
           selectionMode: "multiple";
           type: "dynamicList";
         }
           | {
           default: "";
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           requiredFor?: ... | ...;
           type: "password";
         }
           | {
           default: string;
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           requiredFor?: ... | ...;
           type: "email";
         }
           | {
           default: string;
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           requiredFor?: ... | ...;
           type: "url";
         }
           | {
           default: string;
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           requiredFor?: ... | ...;
           type: "tel";
        })[];
     };
     eventing?: {
        commerce?: {
           events: ...[];
           provider: {
              description: ...;
              key?: ...;
              label: ...;
           };
        }[];
        external?: {
           events: ...[];
           provider: {
              description: ...;
              key?: ...;
              label: ...;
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
        env?: ...[];
        label: string;
        requireAdobeAuth?: boolean;
        runtimeAction: string;
        webhook: {
           batch_name: string;
           batch_order?: ... | ...;
           fallback_error_message?: ... | ...;
           fields?: ... | ...;
           headers?: ... | ...;
           hook_name: string;
           method: ... | ... | ... | ...;
           priority?: ... | ...;
           required?: ... | ... | ...;
           rules?: ... | ...;
           soft_timeout?: ... | ...;
           timeout?: ... | ...;
           ttl?: ... | ...;
           webhook_method: string;
           webhook_type: ... | ...;
        };
      }
        | {
        category?: "validation" | "append" | "modification";
        description: string;
        env?: ...[];
        label: string;
        webhook: {
           batch_name: string;
           batch_order?: ... | ...;
           fallback_error_message?: ... | ...;
           fields?: ... | ...;
           headers?: ... | ...;
           hook_name: string;
           method: ... | ... | ... | ...;
           priority?: ... | ...;
           required?: ... | ... | ...;
           rules?: ... | ...;
           soft_timeout?: ... | ...;
           timeout?: ... | ...;
           ttl?: ... | ...;
           url: string;
           webhook_method: string;
           webhook_type: ... | ...;
        };
     })[];
   } & {
   [key: string]: unknown;
   }) => config is TConfig)
     | undefined;
  meta: StepMeta;
  name: TName;
  plan:   | ((input: PlanningInput<TConfig, TSnapshotData>, context: ValidationExecutionContext<TStepCtx>) => Promise<PlanningResult<TPlan>>)
     | undefined;
  type: "leaf";
  uninstall:   | ((config: TConfig, context: ExecutionContext<TStepCtx>) => void | Promise<void>)
     | undefined;
  validate:   | ((config: TConfig, context: ValidationExecutionContext<TStepCtx>) => 
     | ValidationIssue[]
     | Promise<ValidationIssue[]>)
     | undefined;
  when:   | ((config: {
     adminUi?: {
        acl?: {
           children?: ... | ...;
           id: string;
           label: string;
        }[];
        creditMemo?: {
           customAttributeGridColumns?: {
              columns: ...;
              description?: ...;
              label?: ...;
           };
           gridColumns?: {
              columns: ...;
              description: ...;
              label: ...;
              runtimeAction: ...;
           };
           viewButtons?: ...[];
        };
        customer?: {
           gridColumns?: {
              columns: ...;
              description: ...;
              label: ...;
              runtimeAction: ...;
           };
           massActions?: ...[];
        };
        invoice?: {
           gridColumns?: {
              columns: ...;
              description: ...;
              label: ...;
              runtimeAction: ...;
           };
           viewButtons?: ...[];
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
           sandboxPermissions?: ...[];
        };
        nativeUi?: {
           replacedPages: {
              path: ...;
              sandboxPermissions?: ...;
              target: ...;
              title: ...;
           }[];
        };
        newsletter?: {
           gridColumns?: {
              columns: ...;
              description: ...;
              label: ...;
              runtimeAction: ...;
           };
        };
        order?: {
           gridColumns?: {
              columns: ...;
              description: ...;
              label: ...;
              runtimeAction: ...;
           };
           massActions?: ...[];
           viewButtons?: ...[];
        };
        product?: {
           gridColumns?: {
              columns: ...;
              description: ...;
              label: ...;
              runtimeAction: ...;
           };
           massActions?: ...[];
        };
        rma?: {
           viewButtons?: ...[];
        };
        shipment?: {
           gridColumns?: {
              columns: ...;
              description: ...;
              label: ...;
              runtimeAction: ...;
           };
        };
     };
     businessConfig?: {
        schema: (
           | {
           default: string;
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           options: ...[];
           requiredFor?: ... | ...;
           selectionMode: "single";
           type: "list";
         }
           | {
           default: ...[];
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           options: ...[];
           requiredFor?: ... | ...;
           selectionMode: "multiple";
           type: "list";
         }
           | {
           default: string;
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           requiredFor?: ... | ...;
           type: "text";
         }
           | {
           default: boolean;
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           requiredFor?: ... | ...;
           type: "boolean";
         }
           | {
           default: SingleDefaultFactory;
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           options: OptionsFactory;
           requiredFor?: ... | ...;
           selectionMode: "single";
           type: "dynamicList";
         }
           | {
           default?: ... | ...;
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           options: OptionsFactory;
           requiredFor?: ... | ...;
           selectionMode: "multiple";
           type: "dynamicList";
         }
           | {
           default: "";
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           requiredFor?: ... | ...;
           type: "password";
         }
           | {
           default: string;
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           requiredFor?: ... | ...;
           type: "email";
         }
           | {
           default: string;
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           requiredFor?: ... | ...;
           type: "url";
         }
           | {
           default: string;
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           requiredFor?: ... | ...;
           type: "tel";
        })[];
     };
     eventing?: {
        commerce?: {
           events: ...[];
           provider: {
              description: ...;
              key?: ...;
              label: ...;
           };
        }[];
        external?: {
           events: ...[];
           provider: {
              description: ...;
              key?: ...;
              label: ...;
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
        env?: ...[];
        label: string;
        requireAdobeAuth?: boolean;
        runtimeAction: string;
        webhook: {
           batch_name: string;
           batch_order?: ... | ...;
           fallback_error_message?: ... | ...;
           fields?: ... | ...;
           headers?: ... | ...;
           hook_name: string;
           method: ... | ... | ... | ...;
           priority?: ... | ...;
           required?: ... | ... | ...;
           rules?: ... | ...;
           soft_timeout?: ... | ...;
           timeout?: ... | ...;
           ttl?: ... | ...;
           webhook_method: string;
           webhook_type: ... | ...;
        };
      }
        | {
        category?: "validation" | "append" | "modification";
        description: string;
        env?: ...[];
        label: string;
        webhook: {
           batch_name: string;
           batch_order?: ... | ...;
           fallback_error_message?: ... | ...;
           fields?: ... | ...;
           headers?: ... | ...;
           hook_name: string;
           method: ... | ... | ... | ...;
           priority?: ... | ...;
           required?: ... | ... | ...;
           rules?: ... | ...;
           soft_timeout?: ... | ...;
           timeout?: ... | ...;
           ttl?: ... | ...;
           url: string;
           webhook_method: string;
           webhook_type: ... | ...;
        };
     })[];
   } & {
   [key: string]: unknown;
   }) => config is TConfig)
     | undefined;
};
```

Defined in: [aio-commerce-lib-app/source/management/common/workflow/step.ts:272](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-app/source/management/common/workflow/step.ts#L272)

Define a leaf step (executable, no children).

## Type Parameters

| Type Parameter                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Default type                                      |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------- |
| <a id="type-parameter-tname"></a> `TName` _extends_ `string`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | -                                                 |
| <a id="type-parameter-tconfig"></a> `TConfig` _extends_ \{ `adminUi?`: \{ `acl?`: \{ `children?`: \{ `id`: `string`; `label`: `string`; \}[]; `id`: `string`; `label`: `string`; \}[]; `creditMemo?`: \{ `customAttributeGridColumns?`: \{ `columns`: \{ `aclProtected?`: ... \| ... \| ...; `align`: ... \| ... \| ...; `attribute_code`: `string`; `filter?`: ... \| ... \| ...; `id`: `string`; `label`: `string`; \}[]; `description?`: `string`; `label?`: `string`; \}; `gridColumns?`: \{ `columns`: \{ `aclProtected?`: ... \| ... \| ...; `align`: ... \| ... \| ...; `id`: `string`; `label`: `string`; `type`: ... \| ... \| ... \| ... \| ... \| ...; \}[]; `description`: `string`; `label`: `string`; `runtimeAction`: `string`; \}; `viewButtons?`: ( \| \{ `aclProtected?`: ... \| ... \| ...; `confirm?`: ... \| ...; `description?`: ... \| ...; `id`: `string`; `label`: `string`; `level?`: ... \| ... \| ... \| ...; `notifications?`: ... \| ...; `runtimeAction`: `string`; `sortOrder?`: ... \| ...; `timeout?`: ... \| ...; `type`: `"worker"`; \} \| \{ `aclProtected?`: ... \| ... \| ...; `confirm?`: ... \| ...; `description?`: ... \| ...; `id`: `string`; `label`: `string`; `level?`: ... \| ... \| ... \| ...; `notifications?`: ... \| ...; `path`: `string`; `sandboxPermissions?`: ... \| ...; `sortOrder?`: ... \| ...; `title?`: ... \| ...; `type`: `"view"`; \})[]; \}; `customer?`: \{ `gridColumns?`: \{ `columns`: \{ `aclProtected?`: ... \| ... \| ...; `align`: ... \| ... \| ...; `id`: `string`; `label`: `string`; `type`: ... \| ... \| ... \| ... \| ... \| ...; \}[]; `description`: `string`; `label`: `string`; `runtimeAction`: `string`; \}; `massActions?`: ( \| \{ `aclProtected?`: ... \| ... \| ...; `confirm?`: ... \| ...; `description?`: ... \| ...; `id`: `string`; `label`: `string`; `notifications?`: ... \| ...; `path`: `string`; `sandboxPermissions?`: ... \| ...; `selectionLimit?`: ... \| ...; `title?`: ... \| ...; `type`: `"view"`; \} \| \{ `aclProtected?`: ... \| ... \| ...; `confirm?`: ... \| ...; `description?`: ... \| ...; `id`: `string`; `label`: `string`; `notifications?`: ... \| ...; `runtimeAction`: `string`; `selectionLimit?`: ... \| ...; `timeout?`: ... \| ...; `title?`: ... \| ...; `type`: `"worker"`; \})[]; \}; `invoice?`: \{ `gridColumns?`: \{ `columns`: \{ `aclProtected?`: ... \| ... \| ...; `align`: ... \| ... \| ...; `id`: `string`; `label`: `string`; `type`: ... \| ... \| ... \| ... \| ... \| ...; \}[]; `description`: `string`; `label`: `string`; `runtimeAction`: `string`; \}; `viewButtons?`: ( \| \{ `aclProtected?`: ... \| ... \| ...; `confirm?`: ... \| ...; `description?`: ... \| ...; `id`: `string`; `label`: `string`; `level?`: ... \| ... \| ... \| ...; `notifications?`: ... \| ...; `runtimeAction`: `string`; `sortOrder?`: ... \| ...; `timeout?`: ... \| ...; `type`: `"worker"`; \} \| \{ `aclProtected?`: ... \| ... \| ...; `confirm?`: ... \| ...; `description?`: ... \| ...; `id`: `string`; `label`: `string`; `level?`: ... \| ... \| ... \| ...; `notifications?`: ... \| ...; `path`: `string`; `sandboxPermissions?`: ... \| ...; `sortOrder?`: ... \| ...; `title?`: ... \| ...; `type`: `"view"`; \})[]; \}; `menu?`: \{ `aclProtected?`: `boolean`; `description`: `string`; `id`: `string`; `label`: `string`; `pageTitle?`: `string`; `parentMenu?`: \| `"sales"` \| `"catalog"` \| `"customers"` \| `"marketing"` \| `"content"` \| `"reports"` \| `"stores"` \| `"system"`; `sandboxPermissions?`: (`"allow-downloads"` \| `"allow-modals"` \| `"allow-popups"`)[]; \}; `nativeUi?`: \{ `replacedPages`: \{ `path`: `string`; `sandboxPermissions?`: (... \| ... \| ...)[]; `target`: `"order.create"` \| `"return.create"`; `title`: `string`; \}[]; \}; `newsletter?`: \{ `gridColumns?`: \{ `columns`: \{ `aclProtected?`: ... \| ... \| ...; `align`: ... \| ... \| ...; `id`: `string`; `label`: `string`; `type`: ... \| ... \| ... \| ... \| ... \| ...; \}[]; `description`: `string`; `label`: `string`; `runtimeAction`: `string`; \}; \}; `order?`: \{ `gridColumns?`: \{ `columns`: \{ `aclProtected?`: ... \| ... \| ...; `align`: ... \| ... \| ...; `id`: `string`; `label`: `string`; `type`: ... \| ... \| ... \| ... \| ... \| ...; \}[]; `description`: `string`; `label`: `string`; `runtimeAction`: `string`; \}; `massActions?`: ( \| \{ `aclProtected?`: ... \| ... \| ...; `confirm?`: ... \| ...; `description?`: ... \| ...; `id`: `string`; `label`: `string`; `notifications?`: ... \| ...; `path`: `string`; `sandboxPermissions?`: ... \| ...; `selectionLimit?`: ... \| ...; `title?`: ... \| ...; `type`: `"view"`; \} \| \{ `aclProtected?`: ... \| ... \| ...; `confirm?`: ... \| ...; `description?`: ... \| ...; `id`: `string`; `label`: `string`; `notifications?`: ... \| ...; `runtimeAction`: `string`; `selectionLimit?`: ... \| ...; `timeout?`: ... \| ...; `title?`: ... \| ...; `type`: `"worker"`; \})[]; `viewButtons?`: ( \| \{ `aclProtected?`: ... \| ... \| ...; `confirm?`: ... \| ...; `description?`: ... \| ...; `id`: `string`; `label`: `string`; `level?`: ... \| ... \| ... \| ...; `notifications?`: ... \| ...; `path`: `string`; `sandboxPermissions?`: ... \| ...; `sortOrder?`: ... \| ...; `type`: `"view"`; \} \| \{ `aclProtected?`: ... \| ... \| ...; `confirm?`: ... \| ...; `description?`: ... \| ...; `id`: `string`; `label`: `string`; `level?`: ... \| ... \| ... \| ...; `notifications?`: ... \| ...; `runtimeAction`: `string`; `sortOrder?`: ... \| ...; `timeout?`: ... \| ...; `type`: `"worker"`; \})[]; \}; `product?`: \{ `gridColumns?`: \{ `columns`: \{ `aclProtected?`: ... \| ... \| ...; `align`: ... \| ... \| ...; `id`: `string`; `label`: `string`; `type`: ... \| ... \| ... \| ... \| ... \| ...; \}[]; `description`: `string`; `label`: `string`; `runtimeAction`: `string`; \}; `massActions?`: ( \| \{ `aclProtected?`: ... \| ... \| ...; `confirm?`: ... \| ...; `description?`: ... \| ...; `id`: `string`; `label`: `string`; `notifications?`: ... \| ...; `path`: `string`; `sandboxPermissions?`: ... \| ...; `selectionLimit?`: ... \| ...; `title?`: ... \| ...; `type`: `"view"`; \} \| \{ `aclProtected?`: ... \| ... \| ...; `confirm?`: ... \| ...; `description?`: ... \| ...; `id`: `string`; `label`: `string`; `notifications?`: ... \| ...; `runtimeAction`: `string`; `selectionLimit?`: ... \| ...; `timeout?`: ... \| ...; `title?`: ... \| ...; `type`: `"worker"`; \})[]; \}; `rma?`: \{ `viewButtons?`: ( \| \{ `aclProtected?`: ... \| ... \| ...; `confirm?`: ... \| ...; `description?`: ... \| ...; `id`: `string`; `label`: `string`; `level?`: ... \| ... \| ... \| ...; `notifications?`: ... \| ...; `runtimeAction`: `string`; `sortOrder?`: ... \| ...; `timeout?`: ... \| ...; `type`: `"worker"`; \} \| \{ `aclProtected?`: ... \| ... \| ...; `confirm?`: ... \| ...; `description?`: ... \| ...; `id`: `string`; `label`: `string`; `level?`: ... \| ... \| ... \| ...; `notifications?`: ... \| ...; `path`: `string`; `sandboxPermissions?`: ... \| ...; `sortOrder?`: ... \| ...; `title?`: ... \| ...; `type`: `"view"`; \})[]; \}; `shipment?`: \{ `gridColumns?`: \{ `columns`: \{ `aclProtected?`: ... \| ... \| ...; `align`: ... \| ... \| ...; `id`: `string`; `label`: `string`; `type`: ... \| ... \| ... \| ... \| ... \| ...; \}[]; `description`: `string`; `label`: `string`; `runtimeAction`: `string`; \}; \}; \}; `businessConfig?`: \{ `schema`: ( \| \{ `default`: `string`; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `options`: \{ `label`: `string`; `value`: `string`; \}[]; `requiredFor?`: (`"upgrade"` \| `"save"` \| `"installation"`)[]; `selectionMode`: `"single"`; `type`: `"list"`; \} \| \{ `default`: `string`[]; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `options`: \{ `label`: `string`; `value`: `string`; \}[]; `requiredFor?`: (`"upgrade"` \| `"save"` \| `"installation"`)[]; `selectionMode`: `"multiple"`; `type`: `"list"`; \} \| \{ `default`: `string`; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `requiredFor?`: (`"upgrade"` \| `"save"` \| `"installation"`)[]; `type`: `"text"`; \} \| \{ `default`: `boolean`; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `requiredFor?`: (`"upgrade"` \| `"save"` \| `"installation"`)[]; `type`: `"boolean"`; \} \| \{ `default`: `SingleDefaultFactory`; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `options`: `OptionsFactory`; `requiredFor?`: (`"upgrade"` \| `"save"` \| `"installation"`)[]; `selectionMode`: `"single"`; `type`: `"dynamicList"`; \} \| \{ `default?`: `MultipleDefaultFactory`; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `options`: `OptionsFactory`; `requiredFor?`: (`"upgrade"` \| `"save"` \| `"installation"`)[]; `selectionMode`: `"multiple"`; `type`: `"dynamicList"`; \} \| \{ `default`: `""`; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `requiredFor?`: (`"upgrade"` \| `"save"` \| `"installation"`)[]; `type`: `"password"`; \} \| \{ `default`: `string`; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `requiredFor?`: (`"upgrade"` \| `"save"` \| `"installation"`)[]; `type`: `"email"`; \} \| \{ `default`: `string`; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `requiredFor?`: (`"upgrade"` \| `"save"` \| `"installation"`)[]; `type`: `"url"`; \} \| \{ `default`: `string`; `description?`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label?`: `string`; `name`: `string`; `requiredFor?`: (`"upgrade"` \| `"save"` \| `"installation"`)[]; `type`: `"tel"`; \})[]; \}; `eventing?`: \{ `commerce?`: \{ `events`: \{ `description`: `string`; `destination?`: `string`; `env?`: ...[]; `fields`: \{ `name`: ...; `source?`: ...; \}[]; `force?`: `boolean`; `hipaa_audit_required?`: `boolean`; `label`: `string`; `name`: `string`; `priority?`: `boolean`; `rules?`: ...[]; `runtimeActions`: `string`[]; \}[]; `provider`: \{ `description`: `string`; `key?`: `string`; `label`: `string`; \}; \}[]; `external?`: \{ `events`: \{ `description`: `string`; `env?`: ...[]; `hipaa_audit_required?`: `boolean`; `label`: `string`; `name`: `string`; `runtimeActions`: `string`[]; \}[]; `provider`: \{ `description`: `string`; `key?`: `string`; `label`: `string`; \}; \}[]; \}; `installation?`: \{ `customInstallationSteps?`: \{ `description`: `string`; `name`: `string`; `script`: `string`; \}[]; `messages?`: \{ `postInstallation?`: `string`; `preInstallation?`: `string`; \}; \}; `metadata`: \{ `description`: `string`; `displayName`: `string`; `id`: `string`; `upgradeMode`: `"auto"` \| `"manual"`; `version`: `string`; \}; `webhooks?`: ( \| \{ `category?`: `"validation"` \| `"append"` \| `"modification"`; `description`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label`: `string`; `requireAdobeAuth?`: `boolean`; `runtimeAction`: `string`; `webhook`: \{ `batch_name`: `string`; `batch_order?`: `number`; `fallback_error_message?`: `string`; `fields?`: \{ `name`: `string`; `source?`: ... \| ...; \}[]; `headers?`: \{ `name`: `string`; `value`: `string`; \}[]; `hook_name`: `string`; `method`: `"POST"` \| `"PUT"` \| `"DELETE"` \| `"GET"`; `priority?`: `number`; `required?`: `boolean`; `rules?`: \{ `field`: `string`; `operator`: `string`; `value`: `string`; \}[]; `soft_timeout?`: `number`; `timeout?`: `number`; `ttl?`: `number`; `webhook_method`: `string`; `webhook_type`: `"before"` \| `"after"`; \}; \} \| \{ `category?`: `"validation"` \| `"append"` \| `"modification"`; `description`: `string`; `env?`: (`"paas"` \| `"saas"`)[]; `label`: `string`; `webhook`: \{ `batch_name`: `string`; `batch_order?`: `number`; `fallback_error_message?`: `string`; `fields?`: \{ `name`: `string`; `source?`: ... \| ...; \}[]; `headers?`: \{ `name`: `string`; `value`: `string`; \}[]; `hook_name`: `string`; `method`: `"POST"` \| `"PUT"` \| `"DELETE"` \| `"GET"`; `priority?`: `number`; `required?`: `boolean`; `rules?`: \{ `field`: `string`; `operator`: `string`; `value`: `string`; \}[]; `soft_timeout?`: `number`; `timeout?`: `number`; `ttl?`: `number`; `url`: `string`; `webhook_method`: `string`; `webhook_type`: `"before"` \| `"after"`; \}; \})[]; \} & \{ \[`key`: `string`\]: `unknown`; \} | -                                                 |
| <a id="type-parameter-tstepctx"></a> `TStepCtx` _extends_ `Record`\<`string`, `unknown`\>                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `Record`\<`string`, `unknown`\>                   |
| <a id="type-parameter-toutput"></a> `TOutput`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | `unknown`                                         |
| <a id="type-parameter-tplan"></a> `TPlan` _extends_ `DomainPlan`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | `DomainPlan`                                      |
| <a id="type-parameter-tsnapshotdata"></a> `TSnapshotData` _extends_ [`WorkflowData`](../type-aliases/WorkflowData.md)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | [`WorkflowData`](../type-aliases/WorkflowData.md) |

## Parameters

| Parameter | Type                                                                                                                           |
| --------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `options` | [`LeafStepOptions`](../type-aliases/LeafStepOptions.md)\<`TName`, `TConfig`, `TStepCtx`, `TOutput`, `TPlan`, `TSnapshotData`\> |

## Returns

```ts
{
  apply:   | ((plan: TPlan, context: ApplyContext<TStepCtx, TConfig, TSnapshotData>) => Promise<ApplyResult<TSnapshotData>>)
     | undefined;
  install: (config: TConfig, context: ExecutionContext<TStepCtx>) => TOutput | Promise<TOutput>;
  isConfigured:   | ((config: {
     adminUi?: {
        acl?: {
           children?: ... | ...;
           id: string;
           label: string;
        }[];
        creditMemo?: {
           customAttributeGridColumns?: {
              columns: ...;
              description?: ...;
              label?: ...;
           };
           gridColumns?: {
              columns: ...;
              description: ...;
              label: ...;
              runtimeAction: ...;
           };
           viewButtons?: ...[];
        };
        customer?: {
           gridColumns?: {
              columns: ...;
              description: ...;
              label: ...;
              runtimeAction: ...;
           };
           massActions?: ...[];
        };
        invoice?: {
           gridColumns?: {
              columns: ...;
              description: ...;
              label: ...;
              runtimeAction: ...;
           };
           viewButtons?: ...[];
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
           sandboxPermissions?: ...[];
        };
        nativeUi?: {
           replacedPages: {
              path: ...;
              sandboxPermissions?: ...;
              target: ...;
              title: ...;
           }[];
        };
        newsletter?: {
           gridColumns?: {
              columns: ...;
              description: ...;
              label: ...;
              runtimeAction: ...;
           };
        };
        order?: {
           gridColumns?: {
              columns: ...;
              description: ...;
              label: ...;
              runtimeAction: ...;
           };
           massActions?: ...[];
           viewButtons?: ...[];
        };
        product?: {
           gridColumns?: {
              columns: ...;
              description: ...;
              label: ...;
              runtimeAction: ...;
           };
           massActions?: ...[];
        };
        rma?: {
           viewButtons?: ...[];
        };
        shipment?: {
           gridColumns?: {
              columns: ...;
              description: ...;
              label: ...;
              runtimeAction: ...;
           };
        };
     };
     businessConfig?: {
        schema: (
           | {
           default: string;
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           options: ...[];
           requiredFor?: ... | ...;
           selectionMode: "single";
           type: "list";
         }
           | {
           default: ...[];
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           options: ...[];
           requiredFor?: ... | ...;
           selectionMode: "multiple";
           type: "list";
         }
           | {
           default: string;
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           requiredFor?: ... | ...;
           type: "text";
         }
           | {
           default: boolean;
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           requiredFor?: ... | ...;
           type: "boolean";
         }
           | {
           default: SingleDefaultFactory;
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           options: OptionsFactory;
           requiredFor?: ... | ...;
           selectionMode: "single";
           type: "dynamicList";
         }
           | {
           default?: ... | ...;
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           options: OptionsFactory;
           requiredFor?: ... | ...;
           selectionMode: "multiple";
           type: "dynamicList";
         }
           | {
           default: "";
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           requiredFor?: ... | ...;
           type: "password";
         }
           | {
           default: string;
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           requiredFor?: ... | ...;
           type: "email";
         }
           | {
           default: string;
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           requiredFor?: ... | ...;
           type: "url";
         }
           | {
           default: string;
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           requiredFor?: ... | ...;
           type: "tel";
        })[];
     };
     eventing?: {
        commerce?: {
           events: ...[];
           provider: {
              description: ...;
              key?: ...;
              label: ...;
           };
        }[];
        external?: {
           events: ...[];
           provider: {
              description: ...;
              key?: ...;
              label: ...;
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
        env?: ...[];
        label: string;
        requireAdobeAuth?: boolean;
        runtimeAction: string;
        webhook: {
           batch_name: string;
           batch_order?: ... | ...;
           fallback_error_message?: ... | ...;
           fields?: ... | ...;
           headers?: ... | ...;
           hook_name: string;
           method: ... | ... | ... | ...;
           priority?: ... | ...;
           required?: ... | ... | ...;
           rules?: ... | ...;
           soft_timeout?: ... | ...;
           timeout?: ... | ...;
           ttl?: ... | ...;
           webhook_method: string;
           webhook_type: ... | ...;
        };
      }
        | {
        category?: "validation" | "append" | "modification";
        description: string;
        env?: ...[];
        label: string;
        webhook: {
           batch_name: string;
           batch_order?: ... | ...;
           fallback_error_message?: ... | ...;
           fields?: ... | ...;
           headers?: ... | ...;
           hook_name: string;
           method: ... | ... | ... | ...;
           priority?: ... | ...;
           required?: ... | ... | ...;
           rules?: ... | ...;
           soft_timeout?: ... | ...;
           timeout?: ... | ...;
           ttl?: ... | ...;
           url: string;
           webhook_method: string;
           webhook_type: ... | ...;
        };
     })[];
   } & {
   [key: string]: unknown;
   }) => config is TConfig)
     | undefined;
  meta: StepMeta;
  name: TName;
  plan:   | ((input: PlanningInput<TConfig, TSnapshotData>, context: ValidationExecutionContext<TStepCtx>) => Promise<PlanningResult<TPlan>>)
     | undefined;
  type: "leaf";
  uninstall:   | ((config: TConfig, context: ExecutionContext<TStepCtx>) => void | Promise<void>)
     | undefined;
  validate:   | ((config: TConfig, context: ValidationExecutionContext<TStepCtx>) => 
     | ValidationIssue[]
     | Promise<ValidationIssue[]>)
     | undefined;
  when:   | ((config: {
     adminUi?: {
        acl?: {
           children?: ... | ...;
           id: string;
           label: string;
        }[];
        creditMemo?: {
           customAttributeGridColumns?: {
              columns: ...;
              description?: ...;
              label?: ...;
           };
           gridColumns?: {
              columns: ...;
              description: ...;
              label: ...;
              runtimeAction: ...;
           };
           viewButtons?: ...[];
        };
        customer?: {
           gridColumns?: {
              columns: ...;
              description: ...;
              label: ...;
              runtimeAction: ...;
           };
           massActions?: ...[];
        };
        invoice?: {
           gridColumns?: {
              columns: ...;
              description: ...;
              label: ...;
              runtimeAction: ...;
           };
           viewButtons?: ...[];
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
           sandboxPermissions?: ...[];
        };
        nativeUi?: {
           replacedPages: {
              path: ...;
              sandboxPermissions?: ...;
              target: ...;
              title: ...;
           }[];
        };
        newsletter?: {
           gridColumns?: {
              columns: ...;
              description: ...;
              label: ...;
              runtimeAction: ...;
           };
        };
        order?: {
           gridColumns?: {
              columns: ...;
              description: ...;
              label: ...;
              runtimeAction: ...;
           };
           massActions?: ...[];
           viewButtons?: ...[];
        };
        product?: {
           gridColumns?: {
              columns: ...;
              description: ...;
              label: ...;
              runtimeAction: ...;
           };
           massActions?: ...[];
        };
        rma?: {
           viewButtons?: ...[];
        };
        shipment?: {
           gridColumns?: {
              columns: ...;
              description: ...;
              label: ...;
              runtimeAction: ...;
           };
        };
     };
     businessConfig?: {
        schema: (
           | {
           default: string;
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           options: ...[];
           requiredFor?: ... | ...;
           selectionMode: "single";
           type: "list";
         }
           | {
           default: ...[];
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           options: ...[];
           requiredFor?: ... | ...;
           selectionMode: "multiple";
           type: "list";
         }
           | {
           default: string;
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           requiredFor?: ... | ...;
           type: "text";
         }
           | {
           default: boolean;
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           requiredFor?: ... | ...;
           type: "boolean";
         }
           | {
           default: SingleDefaultFactory;
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           options: OptionsFactory;
           requiredFor?: ... | ...;
           selectionMode: "single";
           type: "dynamicList";
         }
           | {
           default?: ... | ...;
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           options: OptionsFactory;
           requiredFor?: ... | ...;
           selectionMode: "multiple";
           type: "dynamicList";
         }
           | {
           default: "";
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           requiredFor?: ... | ...;
           type: "password";
         }
           | {
           default: string;
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           requiredFor?: ... | ...;
           type: "email";
         }
           | {
           default: string;
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           requiredFor?: ... | ...;
           type: "url";
         }
           | {
           default: string;
           description?: ... | ...;
           env?: ... | ...;
           label?: ... | ...;
           name: string;
           requiredFor?: ... | ...;
           type: "tel";
        })[];
     };
     eventing?: {
        commerce?: {
           events: ...[];
           provider: {
              description: ...;
              key?: ...;
              label: ...;
           };
        }[];
        external?: {
           events: ...[];
           provider: {
              description: ...;
              key?: ...;
              label: ...;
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
        env?: ...[];
        label: string;
        requireAdobeAuth?: boolean;
        runtimeAction: string;
        webhook: {
           batch_name: string;
           batch_order?: ... | ...;
           fallback_error_message?: ... | ...;
           fields?: ... | ...;
           headers?: ... | ...;
           hook_name: string;
           method: ... | ... | ... | ...;
           priority?: ... | ...;
           required?: ... | ... | ...;
           rules?: ... | ...;
           soft_timeout?: ... | ...;
           timeout?: ... | ...;
           ttl?: ... | ...;
           webhook_method: string;
           webhook_type: ... | ...;
        };
      }
        | {
        category?: "validation" | "append" | "modification";
        description: string;
        env?: ...[];
        label: string;
        webhook: {
           batch_name: string;
           batch_order?: ... | ...;
           fallback_error_message?: ... | ...;
           fields?: ... | ...;
           headers?: ... | ...;
           hook_name: string;
           method: ... | ... | ... | ...;
           priority?: ... | ...;
           required?: ... | ... | ...;
           rules?: ... | ...;
           soft_timeout?: ... | ...;
           timeout?: ... | ...;
           ttl?: ... | ...;
           url: string;
           webhook_method: string;
           webhook_type: ... | ...;
        };
     })[];
   } & {
   [key: string]: unknown;
   }) => config is TConfig)
     | undefined;
}
```

### apply

```ts
apply: 
  | ((plan: TPlan, context: ApplyContext<TStepCtx, TConfig, TSnapshotData>) => Promise<ApplyResult<TSnapshotData>>)
  | undefined = options.apply;
```

### install

```ts
install: (config: TConfig, context: ExecutionContext<TStepCtx>) => TOutput | Promise<TOutput> = options.install;
```

#### Parameters

| Parameter | Type                                                                    |
| --------- | ----------------------------------------------------------------------- |
| `config`  | `TConfig`                                                               |
| `context` | [`ExecutionContext`](../type-aliases/ExecutionContext.md)\<`TStepCtx`\> |

#### Returns

`TOutput` \| `Promise`\<`TOutput`\>

### isConfigured

```ts
isConfigured: 
  | ((config: {
  adminUi?: {
     acl?: {
        children?: ... | ...;
        id: string;
        label: string;
     }[];
     creditMemo?: {
        customAttributeGridColumns?: {
           columns: ...;
           description?: ...;
           label?: ...;
        };
        gridColumns?: {
           columns: ...;
           description: ...;
           label: ...;
           runtimeAction: ...;
        };
        viewButtons?: ...[];
     };
     customer?: {
        gridColumns?: {
           columns: ...;
           description: ...;
           label: ...;
           runtimeAction: ...;
        };
        massActions?: ...[];
     };
     invoice?: {
        gridColumns?: {
           columns: ...;
           description: ...;
           label: ...;
           runtimeAction: ...;
        };
        viewButtons?: ...[];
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
        sandboxPermissions?: ...[];
     };
     nativeUi?: {
        replacedPages: {
           path: ...;
           sandboxPermissions?: ...;
           target: ...;
           title: ...;
        }[];
     };
     newsletter?: {
        gridColumns?: {
           columns: ...;
           description: ...;
           label: ...;
           runtimeAction: ...;
        };
     };
     order?: {
        gridColumns?: {
           columns: ...;
           description: ...;
           label: ...;
           runtimeAction: ...;
        };
        massActions?: ...[];
        viewButtons?: ...[];
     };
     product?: {
        gridColumns?: {
           columns: ...;
           description: ...;
           label: ...;
           runtimeAction: ...;
        };
        massActions?: ...[];
     };
     rma?: {
        viewButtons?: ...[];
     };
     shipment?: {
        gridColumns?: {
           columns: ...;
           description: ...;
           label: ...;
           runtimeAction: ...;
        };
     };
  };
  businessConfig?: {
     schema: (
        | {
        default: string;
        description?: ... | ...;
        env?: ... | ...;
        label?: ... | ...;
        name: string;
        options: ...[];
        requiredFor?: ... | ...;
        selectionMode: "single";
        type: "list";
      }
        | {
        default: ...[];
        description?: ... | ...;
        env?: ... | ...;
        label?: ... | ...;
        name: string;
        options: ...[];
        requiredFor?: ... | ...;
        selectionMode: "multiple";
        type: "list";
      }
        | {
        default: string;
        description?: ... | ...;
        env?: ... | ...;
        label?: ... | ...;
        name: string;
        requiredFor?: ... | ...;
        type: "text";
      }
        | {
        default: boolean;
        description?: ... | ...;
        env?: ... | ...;
        label?: ... | ...;
        name: string;
        requiredFor?: ... | ...;
        type: "boolean";
      }
        | {
        default: SingleDefaultFactory;
        description?: ... | ...;
        env?: ... | ...;
        label?: ... | ...;
        name: string;
        options: OptionsFactory;
        requiredFor?: ... | ...;
        selectionMode: "single";
        type: "dynamicList";
      }
        | {
        default?: ... | ...;
        description?: ... | ...;
        env?: ... | ...;
        label?: ... | ...;
        name: string;
        options: OptionsFactory;
        requiredFor?: ... | ...;
        selectionMode: "multiple";
        type: "dynamicList";
      }
        | {
        default: "";
        description?: ... | ...;
        env?: ... | ...;
        label?: ... | ...;
        name: string;
        requiredFor?: ... | ...;
        type: "password";
      }
        | {
        default: string;
        description?: ... | ...;
        env?: ... | ...;
        label?: ... | ...;
        name: string;
        requiredFor?: ... | ...;
        type: "email";
      }
        | {
        default: string;
        description?: ... | ...;
        env?: ... | ...;
        label?: ... | ...;
        name: string;
        requiredFor?: ... | ...;
        type: "url";
      }
        | {
        default: string;
        description?: ... | ...;
        env?: ... | ...;
        label?: ... | ...;
        name: string;
        requiredFor?: ... | ...;
        type: "tel";
     })[];
  };
  eventing?: {
     commerce?: {
        events: ...[];
        provider: {
           description: ...;
           key?: ...;
           label: ...;
        };
     }[];
     external?: {
        events: ...[];
        provider: {
           description: ...;
           key?: ...;
           label: ...;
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
     env?: ...[];
     label: string;
     requireAdobeAuth?: boolean;
     runtimeAction: string;
     webhook: {
        batch_name: string;
        batch_order?: ... | ...;
        fallback_error_message?: ... | ...;
        fields?: ... | ...;
        headers?: ... | ...;
        hook_name: string;
        method: ... | ... | ... | ...;
        priority?: ... | ...;
        required?: ... | ... | ...;
        rules?: ... | ...;
        soft_timeout?: ... | ...;
        timeout?: ... | ...;
        ttl?: ... | ...;
        webhook_method: string;
        webhook_type: ... | ...;
     };
   }
     | {
     category?: "validation" | "append" | "modification";
     description: string;
     env?: ...[];
     label: string;
     webhook: {
        batch_name: string;
        batch_order?: ... | ...;
        fallback_error_message?: ... | ...;
        fields?: ... | ...;
        headers?: ... | ...;
        hook_name: string;
        method: ... | ... | ... | ...;
        priority?: ... | ...;
        required?: ... | ... | ...;
        rules?: ... | ...;
        soft_timeout?: ... | ...;
        timeout?: ... | ...;
        ttl?: ... | ...;
        url: string;
        webhook_method: string;
        webhook_type: ... | ...;
     };
  })[];
} & {
[key: string]: unknown;
}) => config is TConfig)
  | undefined = options.isConfigured;
```

### meta

```ts
meta: StepMeta = options.meta;
```

### name

```ts
name: TName = options.name;
```

### plan

```ts
plan: 
  | ((input: PlanningInput<TConfig, TSnapshotData>, context: ValidationExecutionContext<TStepCtx>) => Promise<PlanningResult<TPlan>>)
  | undefined = options.plan;
```

### type

```ts
type: "leaf" = "leaf";
```

### uninstall

```ts
uninstall: 
  | ((config: TConfig, context: ExecutionContext<TStepCtx>) => void | Promise<void>)
  | undefined = options.uninstall;
```

### validate

```ts
validate: 
  | ((config: TConfig, context: ValidationExecutionContext<TStepCtx>) => 
  | ValidationIssue[]
  | Promise<ValidationIssue[]>)
  | undefined = options.validate;
```

### when

```ts
when: 
  | ((config: {
  adminUi?: {
     acl?: {
        children?: ... | ...;
        id: string;
        label: string;
     }[];
     creditMemo?: {
        customAttributeGridColumns?: {
           columns: ...;
           description?: ...;
           label?: ...;
        };
        gridColumns?: {
           columns: ...;
           description: ...;
           label: ...;
           runtimeAction: ...;
        };
        viewButtons?: ...[];
     };
     customer?: {
        gridColumns?: {
           columns: ...;
           description: ...;
           label: ...;
           runtimeAction: ...;
        };
        massActions?: ...[];
     };
     invoice?: {
        gridColumns?: {
           columns: ...;
           description: ...;
           label: ...;
           runtimeAction: ...;
        };
        viewButtons?: ...[];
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
        sandboxPermissions?: ...[];
     };
     nativeUi?: {
        replacedPages: {
           path: ...;
           sandboxPermissions?: ...;
           target: ...;
           title: ...;
        }[];
     };
     newsletter?: {
        gridColumns?: {
           columns: ...;
           description: ...;
           label: ...;
           runtimeAction: ...;
        };
     };
     order?: {
        gridColumns?: {
           columns: ...;
           description: ...;
           label: ...;
           runtimeAction: ...;
        };
        massActions?: ...[];
        viewButtons?: ...[];
     };
     product?: {
        gridColumns?: {
           columns: ...;
           description: ...;
           label: ...;
           runtimeAction: ...;
        };
        massActions?: ...[];
     };
     rma?: {
        viewButtons?: ...[];
     };
     shipment?: {
        gridColumns?: {
           columns: ...;
           description: ...;
           label: ...;
           runtimeAction: ...;
        };
     };
  };
  businessConfig?: {
     schema: (
        | {
        default: string;
        description?: ... | ...;
        env?: ... | ...;
        label?: ... | ...;
        name: string;
        options: ...[];
        requiredFor?: ... | ...;
        selectionMode: "single";
        type: "list";
      }
        | {
        default: ...[];
        description?: ... | ...;
        env?: ... | ...;
        label?: ... | ...;
        name: string;
        options: ...[];
        requiredFor?: ... | ...;
        selectionMode: "multiple";
        type: "list";
      }
        | {
        default: string;
        description?: ... | ...;
        env?: ... | ...;
        label?: ... | ...;
        name: string;
        requiredFor?: ... | ...;
        type: "text";
      }
        | {
        default: boolean;
        description?: ... | ...;
        env?: ... | ...;
        label?: ... | ...;
        name: string;
        requiredFor?: ... | ...;
        type: "boolean";
      }
        | {
        default: SingleDefaultFactory;
        description?: ... | ...;
        env?: ... | ...;
        label?: ... | ...;
        name: string;
        options: OptionsFactory;
        requiredFor?: ... | ...;
        selectionMode: "single";
        type: "dynamicList";
      }
        | {
        default?: ... | ...;
        description?: ... | ...;
        env?: ... | ...;
        label?: ... | ...;
        name: string;
        options: OptionsFactory;
        requiredFor?: ... | ...;
        selectionMode: "multiple";
        type: "dynamicList";
      }
        | {
        default: "";
        description?: ... | ...;
        env?: ... | ...;
        label?: ... | ...;
        name: string;
        requiredFor?: ... | ...;
        type: "password";
      }
        | {
        default: string;
        description?: ... | ...;
        env?: ... | ...;
        label?: ... | ...;
        name: string;
        requiredFor?: ... | ...;
        type: "email";
      }
        | {
        default: string;
        description?: ... | ...;
        env?: ... | ...;
        label?: ... | ...;
        name: string;
        requiredFor?: ... | ...;
        type: "url";
      }
        | {
        default: string;
        description?: ... | ...;
        env?: ... | ...;
        label?: ... | ...;
        name: string;
        requiredFor?: ... | ...;
        type: "tel";
     })[];
  };
  eventing?: {
     commerce?: {
        events: ...[];
        provider: {
           description: ...;
           key?: ...;
           label: ...;
        };
     }[];
     external?: {
        events: ...[];
        provider: {
           description: ...;
           key?: ...;
           label: ...;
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
     env?: ...[];
     label: string;
     requireAdobeAuth?: boolean;
     runtimeAction: string;
     webhook: {
        batch_name: string;
        batch_order?: ... | ...;
        fallback_error_message?: ... | ...;
        fields?: ... | ...;
        headers?: ... | ...;
        hook_name: string;
        method: ... | ... | ... | ...;
        priority?: ... | ...;
        required?: ... | ... | ...;
        rules?: ... | ...;
        soft_timeout?: ... | ...;
        timeout?: ... | ...;
        ttl?: ... | ...;
        webhook_method: string;
        webhook_type: ... | ...;
     };
   }
     | {
     category?: "validation" | "append" | "modification";
     description: string;
     env?: ...[];
     label: string;
     webhook: {
        batch_name: string;
        batch_order?: ... | ...;
        fallback_error_message?: ... | ...;
        fields?: ... | ...;
        headers?: ... | ...;
        hook_name: string;
        method: ... | ... | ... | ...;
        priority?: ... | ...;
        required?: ... | ... | ...;
        rules?: ... | ...;
        soft_timeout?: ... | ...;
        timeout?: ... | ...;
        ttl?: ... | ...;
        url: string;
        webhook_method: string;
        webhook_type: ... | ...;
     };
  })[];
} & {
[key: string]: unknown;
}) => config is TConfig)
  | undefined = options.when;
```

## Example

```typescript
const createProviders = defineLeafStep({
  name: "providers",
  meta: { install: { label: "Create Providers", description: "Creates I/O Events providers" } },
  install: async ({ config, stepContext }) => {
    const { eventsClient } = stepContext;
    return eventsClient.createProvider(config.eventing);
  },
});
```
