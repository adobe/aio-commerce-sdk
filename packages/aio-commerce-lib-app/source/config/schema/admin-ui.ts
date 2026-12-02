/*
 * Copyright 2026 Adobe. All rights reserved.
 * This file is licensed to you under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software distributed under
 * the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR REPRESENTATIONS
 * OF ANY KIND, either express or implied. See the License for the specific language
 * governing permissions and limitations under the License.
 */

import { sanitizeSegment } from "@adobe/aio-commerce-lib-admin-ui/api";
import { COMMERCE_MENUS } from "@adobe/aio-commerce-lib-admin-ui/menu";
import {
  nonEmptyStringValueSchema,
  positiveNumberValueSchema,
} from "@aio-commerce-sdk/runtime-utils/valibot";
import * as v from "valibot";

import type { AnyCommerceAppConfig, CommerceAppConfigOutputModel } from "./app";

// ─── Shared ───────────────────────────────────────────────────────────────────

/**
 * Whether the given items have distinct ids once Commerce sanitizes them into resource ids.
 * Catches ids that differ only by case or by a character that sanitizes to `_`. Used by the
 * component fields whose ids are otherwise unconstrained (grid columns, mass actions, view buttons).
 */
function hasUniqueSanitizedIds(items: readonly { id: string }[]): boolean {
  const ids = items.map((item) => sanitizeSegment(item.id));
  return new Set(ids).size === ids.length;
}

const SANDBOX_PERMISSION_VALUES = [
  "allow-downloads",
  "allow-modals",
  "allow-popups",
] as const satisfies string[];

const ALLOW_PERMISSION_VALUES = [
  "autoplay",
  "microphone",
] as const satisfies string[];

/**
 * Builds a schema for a non-empty, duplicate-free list of iframe permissions.
 * @param field - The config field name, used in error messages.
 * @param kind - The permission kind, used in error messages (e.g. `sandbox`).
 * @param values - The accepted permission values.
 */
function permissionListSchema<const TValues extends readonly string[]>(
  field: string,
  kind: string,
  values: TValues,
) {
  return v.pipe(
    v.array(
      v.picklist(
        values,
        `Invalid ${kind} permission. Accepted values are: ${values.join(", ")}`,
      ),
    ),
    v.minLength(
      1,
      `${field} must contain at least one permission when it's defined`,
    ),
    v.check(
      (permissions) => new Set(permissions).size === permissions.length,
      `Duplicate permissions are not allowed in ${field}`,
    ),
  );
}

const SandboxPermissionsSchema = permissionListSchema(
  "sandboxPermissions",
  "sandbox",
  SANDBOX_PERMISSION_VALUES,
);

const AllowPermissionsSchema = permissionListSchema(
  "allow",
  "iframe allow",
  ALLOW_PERMISSION_VALUES,
);

/** Optional iframe permission fields shared by every iframe-based entry. */
const iframePermissionEntries = {
  allow: v.optional(AllowPermissionsSchema),
  sandboxPermissions: v.optional(SandboxPermissionsSchema),
};

const NotificationsSchema = v.object({
  error: v.optional(nonEmptyStringValueSchema("error notification")),
  success: v.optional(nonEmptyStringValueSchema("success notification")),
});

const ConfirmSchema = v.object({
  message: v.optional(nonEmptyStringValueSchema("confirm message")),
  title: v.optional(nonEmptyStringValueSchema("confirm title")),
});

// ─── Grid columns ─────────────────────────────────────────────────────────────

const ColumnTypeSchema = v.picklist([
  "boolean",
  "date",
  "datetime",
  "float",
  "integer",
  "string",
]);

const ColumnAlignSchema = v.picklist(["left", "right", "center"]);

const GridColumnSchema = v.strictObject({
  aclProtected: v.optional(v.boolean()),
  align: ColumnAlignSchema,
  id: nonEmptyStringValueSchema("column ID"),
  label: nonEmptyStringValueSchema("column label"),
  type: ColumnTypeSchema,
});

const GridColumnsSchema = v.object({
  columns: v.pipe(
    v.array(GridColumnSchema),
    v.minLength(1, "At least one grid column is required"),
    v.check(
      (items) => hasUniqueSanitizedIds(items),
      "Grid column ids must be unique after Commerce id sanitization.",
    ),
  ),
  description: nonEmptyStringValueSchema("grid columns description"),
  label: nonEmptyStringValueSchema("grid columns label"),
  runtimeAction: nonEmptyStringValueSchema("runtime action"),
});

// ─── Custom-attribute grid columns ────────────────────────────────────────────

const INVALID_ATTRIBUTE_CODE_PATTERN = /[^A-Za-z0-9_]/u;

const CustomAttributeFilterSchema = v.variant("type", [
  v.strictObject({ type: v.literal("boolean") }),
  v.strictObject({
    conditions: v.pipe(
      v.array(v.picklist(["eq", "neq", "contains"])),
      v.minLength(1, "Text filters require at least one condition"),
    ),
    type: v.literal("text"),
  }),
]);

const CustomAttributeGridColumnSchema = v.strictObject({
  aclProtected: v.optional(v.boolean()),
  align: ColumnAlignSchema,
  attribute_code: v.pipe(
    nonEmptyStringValueSchema("custom attribute code"),
    v.maxLength(255, "Custom attribute codes must not exceed 255 characters"),
    v.check(
      (code) => !INVALID_ATTRIBUTE_CODE_PATTERN.test(code),
      'Custom attribute codes may contain only ASCII letters, digits, and "_"',
    ),
  ),
  filter: v.optional(CustomAttributeFilterSchema),
  id: v.pipe(
    nonEmptyStringValueSchema("column ID"),
    v.check((id) => id.trim().length > 0, "Column IDs must not be blank"),
  ),
  label: v.pipe(
    nonEmptyStringValueSchema("column label"),
    v.check(
      (label) => label.trim().length > 0,
      "Column labels must not be blank",
    ),
  ),
});

const CustomAttributeGridColumnsSchema = v.strictObject({
  columns: v.pipe(
    v.array(CustomAttributeGridColumnSchema),
    v.minLength(1, "At least one custom-attribute grid column is required"),
    v.check(
      (items) => hasUniqueSanitizedIds(items),
      "Grid column ids must be unique after Commerce id sanitization.",
    ),
  ),
  description: v.optional(
    nonEmptyStringValueSchema("custom-attribute grid columns description"),
  ),
  label: v.optional(
    nonEmptyStringValueSchema("custom-attribute grid columns label"),
  ),
});

// ─── Mass actions ─────────────────────────────────────────────────────────────

/** Fields shared by both mass-action variants. `description` is flat — no `installation` nesting. */
const massActionCommonEntries = {
  aclProtected: v.optional(v.boolean()),
  confirm: v.optional(ConfirmSchema),
  description: v.optional(nonEmptyStringValueSchema("mass action description")),
  id: nonEmptyStringValueSchema("mass action ID"),
  label: nonEmptyStringValueSchema("mass action label"),
  notifications: v.optional(NotificationsSchema),
  selectionLimit: v.optional(positiveNumberValueSchema("selectionLimit")),
  title: v.optional(nonEmptyStringValueSchema("mass action page title")),
};

/** `type: "view"` mass action — renders an iframe at `path`. */
const ViewMassActionSchema = v.strictObject({
  ...massActionCommonEntries,
  ...iframePermissionEntries,
  path: nonEmptyStringValueSchema("mass action path"),
  type: v.literal("view"),
});

/** `type: "worker"` mass action — invokes a workerProcess runtime action. */
const WorkerMassActionSchema = v.strictObject({
  ...massActionCommonEntries,
  runtimeAction: nonEmptyStringValueSchema("runtimeAction"),
  timeout: v.optional(positiveNumberValueSchema("timeout")),
  type: v.literal("worker"),
});

/**
 * A mass action entry discriminated by `type`: `"view"` renders an iframe;
 * `"worker"` invokes a runtime action.
 */
const MassActionSchema = v.variant(
  "type",
  [ViewMassActionSchema, WorkerMassActionSchema],
  'mass action "type" must be either "view" or "worker"',
);

// ─── View buttons ─────────────────────────────────────────────────────────────

const ViewButtonLevelSchema = v.picklist([-1, 0, 1]);

const ViewButtonViewSchema = v.strictObject({
  ...iframePermissionEntries,
  aclProtected: v.optional(v.boolean()),
  confirm: v.optional(ConfirmSchema),
  description: v.optional(nonEmptyStringValueSchema("view button description")),
  id: nonEmptyStringValueSchema("view button ID"),
  label: nonEmptyStringValueSchema("view button label"),
  level: v.optional(ViewButtonLevelSchema),
  notifications: v.optional(NotificationsSchema),
  path: nonEmptyStringValueSchema("view button path"),
  sortOrder: v.optional(positiveNumberValueSchema("sortOrder")),
  type: v.literal("view"),
});
const ViewButtonWorkerSchema = v.strictObject({
  aclProtected: v.optional(v.boolean()),
  confirm: v.optional(ConfirmSchema),
  description: v.optional(nonEmptyStringValueSchema("view button description")),
  id: nonEmptyStringValueSchema("view button ID"),
  label: nonEmptyStringValueSchema("view button label"),
  level: v.optional(ViewButtonLevelSchema),
  notifications: v.optional(NotificationsSchema),
  runtimeAction: nonEmptyStringValueSchema("runtime action"),
  sortOrder: v.optional(positiveNumberValueSchema("sortOrder")),
  timeout: v.optional(positiveNumberValueSchema("timeout")),
  type: v.literal("worker"),
});

const OrderViewButtonSchema = v.variant("type", [
  ViewButtonViewSchema,
  ViewButtonWorkerSchema,
]);

// Shared by invoice, credit memo, and return view buttons: view variants accept an optional page title.
const TitledViewButtonSchema = v.variant("type", [
  v.strictObject({
    ...ViewButtonViewSchema.entries,
    title: v.optional(nonEmptyStringValueSchema("view button page title")),
  }),
  ViewButtonWorkerSchema,
]);

const InvoiceViewButtonSchema = TitledViewButtonSchema;
const CreditMemoViewButtonSchema = TitledViewButtonSchema;
const RmaViewButtonSchema = TitledViewButtonSchema;

// ─── Entity extension points ──────────────────────────────────────────────────

const MassActionsSchema = v.pipe(
  v.array(MassActionSchema),
  v.check(
    (items) => hasUniqueSanitizedIds(items),
    "Mass action ids must be unique after Commerce id sanitization.",
  ),
);

const AdminUiOrderSchema = v.object({
  gridColumns: v.optional(GridColumnsSchema),
  massActions: v.optional(MassActionsSchema),
  viewButtons: v.optional(
    v.pipe(
      v.array(OrderViewButtonSchema),
      v.check(
        (items) => hasUniqueSanitizedIds(items),
        "Order view button ids must be unique after Commerce id sanitization.",
      ),
    ),
  ),
});

const AdminUiGridAndMassActionEntitySchema = v.object({
  gridColumns: v.optional(GridColumnsSchema),
  massActions: v.optional(MassActionsSchema),
});

const AdminUiInvoiceSchema = v.object({
  gridColumns: v.optional(GridColumnsSchema),
  viewButtons: v.optional(
    v.pipe(
      v.array(InvoiceViewButtonSchema),
      v.check(
        (items) => hasUniqueSanitizedIds(items),
        "Invoice view button ids must be unique after Commerce id sanitization.",
      ),
    ),
  ),
});

const AdminUiCreditMemoSchema = v.pipe(
  v.object({
    customAttributeGridColumns: v.optional(CustomAttributeGridColumnsSchema),
    gridColumns: v.optional(GridColumnsSchema),
    viewButtons: v.optional(
      v.pipe(
        v.array(CreditMemoViewButtonSchema),
        v.check(
          (items) => hasUniqueSanitizedIds(items),
          "Credit memo view button ids must be unique after Commerce id sanitization.",
        ),
      ),
    ),
  }),
  v.forward(
    v.check(
      ({ customAttributeGridColumns, gridColumns }) =>
        !customAttributeGridColumns ||
        hasUniqueSanitizedIds([
          ...(gridColumns?.columns ?? []),
          ...customAttributeGridColumns.columns,
        ]),
      "Runtime and custom-attribute grid column ids must be unique after Commerce id sanitization.",
    ),
    ["customAttributeGridColumns", "columns"],
  ),
);

// Returns (RMA) expose view buttons only — no grid columns or mass actions.
const AdminUiRmaSchema = v.object({
  viewButtons: v.optional(
    v.pipe(
      v.array(RmaViewButtonSchema),
      v.check(
        (items) => hasUniqueSanitizedIds(items),
        "Return view button ids must be unique after Commerce id sanitization.",
      ),
    ),
  ),
});

// Shared by shipment and newsletter: these expose grid columns only — no mass actions or view buttons.
const AdminUiGridOnlyEntitySchema = v.object({
  gridColumns: v.optional(GridColumnsSchema),
});

const MenuIdSchema = v.pipe(
  nonEmptyStringValueSchema("menu ID"),
  v.regex(
    /^[A-Za-z0-9_/:]+$/u,
    'Menu ID may contain only letters, digits, "/", ":", and "_"',
  ),
);

const MenuSchema = v.object({
  ...iframePermissionEntries,
  /**
   * When `true`, Commerce auto-generates a per-app ACL resource id from `metadata.id`
   * and injects it into the Adobe Commerce User Roles permission tree, allowing role-based
   * access control per app menu.
   */
  aclProtected: v.optional(v.boolean()),
  description: nonEmptyStringValueSchema("menu description"),
  id: MenuIdSchema,
  label: nonEmptyStringValueSchema("menu label"),
  pageTitle: v.optional(nonEmptyStringValueSchema("menu page title")),
  parentMenu: v.optional(
    v.picklist(
      COMMERCE_MENUS,
      "parentMenu must be a known Commerce Admin menu ID",
    ),
  ),
});

const NATIVE_UI_REPLACED_PAGE_TARGETS = [
  "order.create",
  "return.create",
] as const satisfies readonly string[];

const NativeUiReplacedPageSchema = v.strictObject({
  ...iframePermissionEntries,
  path: nonEmptyStringValueSchema("replaced page path"),
  target: v.picklist(
    NATIVE_UI_REPLACED_PAGE_TARGETS,
    `Invalid native UI replaced page target. Accepted values are: ${NATIVE_UI_REPLACED_PAGE_TARGETS.join(", ")}`,
  ),
  title: nonEmptyStringValueSchema("replaced page title"),
});

const NativeUiSchema = v.object({
  replacedPages: v.pipe(
    v.array(NativeUiReplacedPageSchema),
    v.check(
      (pages) =>
        new Set(pages.map((page) => page.target)).size === pages.length,
      "Native UI replaced page targets must be unique.",
    ),
  ),
});

// ─── Custom ACL resources ──────────────────────────────────────────────────────

// Restricted to the characters Commerce leaves untouched when deriving the ACL resource id
// (it lowercases and maps every other character to "_"). Requiring the id to already be in that
// canonical form means two distinct ids can never collapse to the same Commerce resource id — so
// the uniqueness checks below, which compare raw ids, are sufficient.
const AclResourceIdSchema = v.pipe(
  nonEmptyStringValueSchema("acl resource ID"),
  v.regex(
    /^[a-z0-9_]+$/u,
    'ACL resource ID may contain only lowercase letters, digits, and "_"',
  ),
);

// The label is rendered as the resource title in the Commerce Admin User Roles tree, which
// constrains titles to between 3 and 50 characters.
const ACL_LABEL_MIN_LENGTH = 3;
const ACL_LABEL_MAX_LENGTH = 50;

const AclResourceLabelSchema = v.pipe(
  nonEmptyStringValueSchema("acl resource label"),
  v.minLength(
    ACL_LABEL_MIN_LENGTH,
    `acl resource label must be at least ${ACL_LABEL_MIN_LENGTH} characters`,
  ),
  v.maxLength(
    ACL_LABEL_MAX_LENGTH,
    `acl resource label must be at most ${ACL_LABEL_MAX_LENGTH} characters`,
  ),
);

/** A single custom ACL resource leaf. Leaves never nest — this is what keeps grouping one level deep. */
const AclResourceLeafSchema = v.strictObject({
  id: AclResourceIdSchema,
  label: AclResourceLabelSchema,
});

/** A top-level acl entry: a leaf, or a group carrying leaf children (exactly one level of nesting). */
const AclResourceEntrySchema = v.strictObject({
  children: v.optional(
    v.pipe(
      v.array(AclResourceLeafSchema),
      v.minLength(1, "An ACL resource group must contain at least one child"),
      v.check(
        (items) => new Set(items.map((i) => i.id)).size === items.length,
        "Child ACL resource ids must be unique within a group.",
      ),
    ),
  ),
  id: AclResourceIdSchema,
  label: AclResourceLabelSchema,
});

/**
 * The Commerce ACL resource ids an `acl` config resolves to, relative to the app root: every
 * top-level entry and group node contributes its own id, and every group child contributes the
 * `<group>_<child>` id Commerce builds by joining segments with "_". Comparing these catches ids
 * that look distinct but collapse to the same Commerce resource (e.g. a leaf `reports_export` vs a
 * group `reports` with a child `export`). Ids are already canonical (see {@link AclResourceIdSchema}).
 */
function aclResourceIdentities(
  entries: readonly { id: string; children?: readonly { id: string }[] }[],
): string[] {
  const ids: string[] = [];
  for (const entry of entries) {
    ids.push(entry.id);
    for (const child of entry.children ?? []) {
      ids.push(`${entry.id}_${child.id}`);
    }
  }
  return ids;
}

const AdminUiAclSchema = v.pipe(
  v.array(AclResourceEntrySchema),
  v.minLength(1, "At least one ACL resource is required when acl is defined"),
  v.check(
    (items) => new Set(items.map((i) => i.id)).size === items.length,
    "Top-level ACL resource ids must be unique.",
  ),
  v.check((items) => {
    const ids = aclResourceIdentities(items);
    return new Set(ids).size === ids.length;
  }, 'Custom ACL resource ids must stay unique after Commerce derivation: a top-level resource id must not equal a group\'s "<group>_<child>" combination.'),
);

// ─── Top-level schema ─────────────────────────────────────────────────────────

/**
 * Schema for Admin UI components, including Credit Memo custom-attribute columns.
 * Custom-attribute columns and custom ACL resources require no backend-ui/2 workers or views.
 */
export const AdminUiSchema = v.object({
  acl: v.optional(AdminUiAclSchema),
  creditMemo: v.optional(AdminUiCreditMemoSchema),
  customer: v.optional(AdminUiGridAndMassActionEntitySchema),
  invoice: v.optional(AdminUiInvoiceSchema),
  menu: v.optional(MenuSchema),
  nativeUi: v.optional(NativeUiSchema),
  newsletter: v.optional(AdminUiGridOnlyEntitySchema),
  order: v.optional(AdminUiOrderSchema),
  product: v.optional(AdminUiGridAndMassActionEntitySchema),
  rma: v.optional(AdminUiRmaSchema),
  shipment: v.optional(AdminUiGridOnlyEntitySchema),
});

// ─── Types ────────────────────────────────────────────────────────────────────

/**
 * The Admin UI configuration for an Adobe Commerce application.
 */
export type AdminUiConfiguration = v.InferInput<typeof AdminUiSchema>;

/**
 * The validated Admin UI configuration for an Adobe Commerce application.
 */
export type AdminUi = v.InferOutput<typeof AdminUiSchema>;

/**
 * Entities that support grid column extensions, in a stable order. Shared so the
 * runtime-action collection and the upgrade planner enumerate the same entities.
 */
export const ADMIN_UI_GRID_COLUMN_ENTITIES = [
  "order",
  "product",
  "customer",
  "invoice",
  "creditMemo",
  "shipment",
  "newsletter",
] as const satisfies readonly Exclude<keyof AdminUi, "acl" | "menu">[];

/** Entities that additionally support mass actions, in a stable order. */
export const ADMIN_UI_MASS_ACTION_ENTITIES = [
  "order",
  "product",
  "customer",
] as const satisfies readonly Exclude<keyof AdminUi, "acl" | "menu">[];

/** Entities that support view buttons, in a stable order. */
export const ADMIN_UI_VIEW_BUTTON_ENTITIES = [
  "order",
  "invoice",
  "creditMemo",
  "rma",
] as const satisfies readonly Exclude<keyof AdminUi, "acl" | "menu">[];

/** A custom ACL resource entry: a leaf or a one-level group of leaves. */
export type AclResourceEntry = v.InferInput<typeof AclResourceEntrySchema>;

/**
 * The validated config of a single Admin UI component: the menu, an entity's
 * runtime or custom-attribute grid columns, a mass action, a view button,
 * a native UI page replacement, or a custom ACL resource entry.
 */
export type AdminUiComponentConfig =
  | v.InferOutput<typeof MenuSchema>
  | v.InferOutput<typeof GridColumnsSchema>
  | v.InferOutput<typeof CustomAttributeGridColumnsSchema>
  | v.InferOutput<typeof MassActionSchema>
  | v.InferOutput<typeof OrderViewButtonSchema>
  | v.InferOutput<typeof NativeUiReplacedPageSchema>
  | v.InferOutput<typeof InvoiceViewButtonSchema>
  | v.InferOutput<typeof CreditMemoViewButtonSchema>
  | v.InferOutput<typeof RmaViewButtonSchema>
  | AclResourceEntry;

/**
 * Grid columns registration configuration.
 */
export type GridColumns = v.InferInput<typeof GridColumnsSchema>;

/**
 * A single grid column definition.
 */
export type GridColumn = v.InferInput<typeof GridColumnSchema>;

/** A Credit Memo column read directly from a serialized Commerce custom attribute. */
export type CustomAttributeGridColumn = v.InferInput<
  typeof CustomAttributeGridColumnSchema
>;

/** Custom-attribute columns declared without a Runtime action. */
export type CustomAttributeGridColumns = v.InferInput<
  typeof CustomAttributeGridColumnsSchema
>;

/** Boolean filtering or an explicit allowlist of text comparisons. */
export type CustomAttributeFilter = v.InferInput<
  typeof CustomAttributeFilterSchema
>;

/**
 * A mass action registration entry (view or worker variant).
 */
export type MassAction = v.InferInput<typeof MassActionSchema>;

/**
 * A view-type mass action.
 */
export type ViewMassAction = v.InferInput<typeof ViewMassActionSchema>;

/**
 * A worker-type mass action.
 */
export type WorkerMassAction = v.InferInput<typeof WorkerMassActionSchema>;

/**
 * An order view button registration entry (v2, `adminUi`).
 */
export type OrderViewButton = v.InferInput<typeof OrderViewButtonSchema>;

/** An invoice view button registration entry (view or worker variant). */
export type InvoiceViewButton = v.InferInput<typeof InvoiceViewButtonSchema>;

/** A credit memo view button registration entry (view or worker variant). */
export type CreditMemoViewButton = v.InferInput<
  typeof CreditMemoViewButtonSchema
>;

/** A return (RMA) view button registration entry (view or worker variant). */
export type RmaViewButton = v.InferInput<typeof RmaViewButtonSchema>;

/**
 * Inlined notification strings on an `adminUi` registration entry.
 */
export type Notifications = v.InferInput<typeof NotificationsSchema>;

/**
 * Admin UI menu registration configuration.
 * Includes the optional `aclProtected` flag — when `true`, Commerce auto-generates
 * a per-app ACL resource from `metadata.id` for role-based menu access control.
 */
export type Menu = v.InferInput<typeof MenuSchema>;

/**
 * A native Commerce Admin form replaced by an application page.
 */
export type NativeUiReplacedPage = v.InferInput<
  typeof NativeUiReplacedPageSchema
>;

/** Config type when `adminUi` configuration is present. */
export type AdminUiConfig<
  T extends AnyCommerceAppConfig = CommerceAppConfigOutputModel,
> = T & {
  adminUi: NonNullable<T["adminUi"]>;
};

/**
 * Check whether the config declares an Admin UI component that requires the
 * `commerce/backend-ui/2` extension point — a menu, grid columns, mass actions,
 * view buttons, or native UI replaced pages. Custom ACL resources are
 * deliberately excluded: they reach Commerce through the `extensibility/1`
 * app-config payload, not backend-ui/2. Custom-attribute grid columns also need
 * no backend-ui/2 registration because Commerce reads their values locally.
 */
export function hasBackendUiV2Components<T extends AnyCommerceAppConfig>(
  config: T,
): config is AdminUiConfig<T> {
  const { adminUi } = config;
  if (!adminUi) {
    return false;
  }

  return Boolean(
    adminUi.menu ||
      adminUi.order?.gridColumns ||
      adminUi.order?.massActions?.length ||
      adminUi.order?.viewButtons?.length ||
      adminUi.product?.gridColumns ||
      adminUi.product?.massActions?.length ||
      adminUi.customer?.gridColumns ||
      adminUi.customer?.massActions?.length ||
      adminUi.invoice?.gridColumns ||
      adminUi.invoice?.viewButtons?.length ||
      adminUi.creditMemo?.gridColumns ||
      adminUi.creditMemo?.viewButtons?.length ||
      adminUi.rma?.viewButtons?.length ||
      adminUi.shipment?.gridColumns ||
      adminUi.nativeUi?.replacedPages?.length ||
      adminUi.newsletter?.gridColumns,
  );
}

/**
 * Whether the Admin UI config needs a web view: a menu, a replaced native page, or a view-type
 * button or mass action.
 */
export function hasAdminUiView(adminUi: AdminUi) {
  if (
    adminUi.menu !== undefined ||
    (adminUi.nativeUi?.replacedPages.length ?? 0) > 0
  ) {
    return true;
  }

  const entries = [
    ...ADMIN_UI_VIEW_BUTTON_ENTITIES.flatMap(
      (key) => adminUi[key]?.viewButtons ?? [],
    ),
    ...ADMIN_UI_MASS_ACTION_ENTITIES.flatMap(
      (key) => adminUi[key]?.massActions ?? [],
    ),
  ];

  return entries.some((entry) => entry.type === "view");
}

/**
 * Check whether the config declares at least one Admin UI component (menu, grid
 * columns, custom-attribute columns, mass actions, view buttons, native UI
 * replaced pages, or custom ACL resources). A component-less `adminUi` block
 * is treated as absent — it registers nothing.
 */
export function hasAdminUi<T extends AnyCommerceAppConfig>(
  config: T,
): config is AdminUiConfig<T> {
  return (
    hasBackendUiV2Components(config) ||
    Boolean(
      config.adminUi?.acl?.length ||
        config.adminUi?.creditMemo?.customAttributeGridColumns,
    )
  );
}
