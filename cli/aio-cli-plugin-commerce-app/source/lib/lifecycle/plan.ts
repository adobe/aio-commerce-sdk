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

import { formatCommand } from "@adobe/aio-cli-lib-commerce/output";
import { Flags } from "@oclif/core";

import { OPERATIONS, operationCommand } from "#lib/lifecycle/run";

import type { Row } from "@adobe/aio-cli-lib-commerce/output";
import type { LifecycleOperation, Plan } from "@aio-commerce-sdk/cams-client";
import type { Association } from "#lib/cams";

/**
 * `--plan` of a command that starts a plan its `preview` printed.
 *
 * @param operation - The operation of the plan.
 */
export function createPlanFlag(operation: LifecycleOperation) {
  return Flags.string({
    description: `Start from this plan of ${OPERATIONS[operation].command} preview without asking.`,
    helpValue: "<id>",
  });
}

/**
 * The versions a plan moves the app between, such as `1.0.0 to 1.1.0`, as far as the plan knows
 * them, or an empty string when it knows neither.
 *
 * @param plan - The plan.
 * @param mark - Marks each version, such as core's `emphasize` for running text.
 */
export function describePlanVersions(
  { sourceVersion, targetVersion }: Plan,
  mark = (version: string) => version,
) {
  return [sourceVersion, targetVersion]
    .filter((version) => version !== null)
    .map(mark)
    .join(" to ");
}

const VERBS = { add: "Add", remove: "Remove", update: "Update" };

/**
 * What an item is, by a step in the path of the domain whose plan changes it, with the verbs that
 * differ from {@link VERBS}.
 */
const ITEM_KINDS: readonly {
  step: string;
  kind: string;
  verbs?: Partial<typeof VERBS>;
}[] = [
  { kind: "Commerce Event", step: "commerce" },
  { kind: "External Event", step: "external" },
  { kind: "Webhook", step: "webhooks" },
  { kind: "Admin UI Component", step: "admin-ui" },
  {
    kind: "Installation Step",
    step: "customInstallationSteps",
    verbs: { add: "Run" },
  },
];

type PlanOperation = Plan["domains"][number]["operations"][number];
type PlanItemRef = NonNullable<PlanOperation["itemRefs"]>[number];

/**
 * The line that names an item a plan changes: a verb for the kinds of its operations, what the item
 * is, and its label and description in quotes, such as
 * `Add Commerce Event "Order placed": "Fires when an order is placed."`
 *
 * @param path - The path of the domain whose plan changes the item.
 * @param item - The item.
 * @param operations - The operations that change it.
 */
function describeItem(
  path: string[],
  { config }: PlanItemRef,
  operations: PlanOperation[],
) {
  const name = config?.label ?? config?.name ?? config?.title;

  if (name === undefined) {
    return operations[0].label;
  }

  const itemKind = ITEM_KINDS.find(({ step }) => path.includes(step));
  const verbs = { ...VERBS, ...itemKind?.verbs };
  const [first, ...others] = new Set(operations.map(({ kind }) => kind));
  const verb =
    others.length === 0 && (first === "add" || first === "remove")
      ? verbs[first]
      : verbs.update;
  const line = [verb, itemKind?.kind, `"${name}"`].filter(Boolean).join(" ");
  return config?.description ? `${line}: "${config.description}"` : line;
}

/**
 * The lines of a plan for review: the changes the app config asks for, and the cleanup of what
 * drifted from it. Each line names one item of the app config, such as a Commerce event, with
 * every operation that changes it, such as its metadata and its subscription. An item goes under
 * cleanup when only drift changes it. An operation that names no item keeps its own label.
 *
 * @param plan - The plan.
 */
export function listPlanOperations({ domains }: Plan) {
  const changes: string[] = [];
  const cleanup: string[] = [];

  for (const { operations, path } of domains) {
    const items = new Map<
      string,
      { item: PlanItemRef; operations: PlanOperation[] }
    >();

    for (const operation of operations) {
      const itemRefs = operation.itemRefs ?? [];

      if (itemRefs.length === 0) {
        (operation.reason === "drift" ? cleanup : changes).push(
          operation.label,
        );
      }

      for (const item of itemRefs) {
        const entry = items.get(item.key) ?? { item, operations: [] };
        entry.operations.push(operation);
        items.set(item.key, entry);
      }
    }

    for (const { item, operations: itemOperations } of items.values()) {
      const drift = itemOperations.every(({ reason }) => reason === "drift");
      (drift ? cleanup : changes).push(
        describeItem(path, item, itemOperations),
      );
    }
  }

  return { changes, cleanup };
}

/**
 * The rows that show a plan for review: its id, the versions it moves the app between, and the
 * operations it runs, one per line.
 *
 * @param plan - The plan.
 */
export function describePlan(plan: Plan) {
  const versions = describePlanVersions(plan);
  const { changes, cleanup } = listPlanOperations(plan);
  const rows: Row[] = [["Plan", plan.id]];

  if (versions) {
    rows.push(["Version", versions]);
  }

  rows.push(["Changes", changes.length > 0 ? changes.join("\n") : "none"]);

  if (cleanup.length > 0) {
    rows.push(["Cleanup", cleanup.join("\n")]);
  }

  return rows;
}

/**
 * The start of a new plan as the step a command confirms. Without a terminal, its refusal names
 * first the command that starts a plan reviewed with the operation's `preview`.
 *
 * @param operation - The operation to start.
 * @param association - The association of the app.
 * @param instanceName - The associated instance as messages name it.
 */
export function createStartStep(
  operation: LifecycleOperation,
  association: Association,
  instanceName: string,
) {
  const { appArgs } = association;
  const preview = formatCommand(
    operationCommand(operation, ["preview"], appArgs),
  );

  return {
    action: operation,
    next: [
      {
        command: operationCommand(operation, ["--plan", "<PLAN_ID>"], appArgs),
        label: `Review a plan with \`${preview}\`, then start it`,
      },
    ],
    target: `the app on ${instanceName}`,
  };
}
