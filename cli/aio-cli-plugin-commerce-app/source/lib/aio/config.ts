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

import { CommandError, getCliEnv } from "@adobe/aio-cli-lib-commerce";
import aioConfig from "@adobe/aio-lib-core-config";
import { PROD_CAMS_URL, STAGE_CAMS_URL } from "@aio-commerce-sdk/cams-client";
import { nonEmptyStringValueSchema } from "@aio-commerce-sdk/runtime-utils/valibot";
import * as v from "valibot";

/** Overrides the CAMS host, for example to reach a QA deployment. */
const CAMS_URL_ENV_VAR = "AIO_COMMERCE_APP_MANAGEMENT_SERVICE_URL";

/** The part of aio's `project` config that names the App Builder workspace. */
const AioProjectSchema = v.object({
  id: nonEmptyStringValueSchema("project.id"),
  org: v.object({
    ims_org_id: nonEmptyStringValueSchema("project.org.ims_org_id"),
  }),
  workspace: v.object({
    id: nonEmptyStringValueSchema("project.workspace.id"),
    name: v.optional(v.string()),
  }),
});

/** The App Builder workspace of the current folder, as `aio app use` selected it. */
export type Workspace = {
  orgId: string;
  projectId: string;
  workspaceId: string;
  workspaceName: string | undefined;
};

/**
 * Reads the App Builder workspace from aio's config: the `.aio` file of the folder, or the
 * `AIO_PROJECT_*` variables in CI.
 *
 * @throws A {@link CommandError} If no workspace is selected.
 */
export function readWorkspace(): Workspace {
  const project = v.safeParse(AioProjectSchema, aioConfig.get("project"));

  if (!project.success) {
    throw new CommandError({
      code: "workspace-not-selected",
      hint: "Run `aio app use` in the app's folder. In CI, set the AIO_PROJECT_* variables.",
      message: "No App Builder workspace is selected for this folder.",
    });
  }

  const { id, org, workspace } = project.output;
  return {
    orgId: org.ims_org_id,
    projectId: id,
    workspaceId: workspace.id,
    workspaceName: workspace.name,
  };
}

/** The part of aio's `console` config that `aio console workspace select` writes. */
const ConsoleSelectionSchema = v.object({
  org: v.object({ code: nonEmptyStringValueSchema("console.org.code") }),
  project: v.object({ id: nonEmptyStringValueSchema("console.project.id") }),
  workspace: v.object({
    id: nonEmptyStringValueSchema("console.workspace.id"),
    name: v.optional(v.string()),
  }),
});

/**
 * Reads the App Builder workspace that `aio console workspace select` selected, from aio's global
 * config only, for a command that runs outside an app project.
 *
 * @throws A {@link CommandError} If no workspace is selected.
 */
export function readConsoleWorkspace(): Workspace {
  const selection = v.safeParse(
    ConsoleSelectionSchema,
    aioConfig.get("console", "global"),
  );

  if (!selection.success) {
    throw new CommandError({
      code: "workspace-not-selected",
      hint: "If not, name the workspace with --workspace, or select one with `aio console workspace select`.",
      message: "No App Builder workspace is selected.",
      possibleCauses: [
        "Did you mean to run the command in the app project's folder?",
      ],
    });
  }

  const { org, project, workspace } = selection.output;
  return {
    orgId: org.code,
    projectId: project.id,
    workspaceId: workspace.id,
    workspaceName: workspace.name,
  };
}

/**
 * A workspace as people read it: its name and id, such as `Stage (4566206088345611234)`, or its id
 * alone when its name is unknown.
 *
 * @param id - The workspace's id.
 * @param name - The workspace's name, when known.
 */
export function formatWorkspace(id: string, name: string | undefined) {
  return name ? `${name} (${id})` : id;
}

/** The CAMS host: the override variable, else stage or prod as aio's CLI environment says. */
export function readCamsBaseUrl() {
  return (
    process.env[CAMS_URL_ENV_VAR] ||
    (getCliEnv() === "stage" ? STAGE_CAMS_URL : PROD_CAMS_URL)
  );
}
