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

/** The path of an extension, relative to the base URL. */
export function extensionPath(extensionId: string) {
  return `v1/extensions/${encodeURIComponent(extensionId)}`;
}

/** The path of a workspace, relative to the base URL. */
export function workspacePath(workspaceId: string) {
  return `v1/workspaces/${encodeURIComponent(workspaceId)}`;
}

/** The path of a run under the path of its lifecycle operation. */
export function runPath(operationPath: string, runId: string) {
  return `${operationPath}/${encodeURIComponent(runId)}`;
}
