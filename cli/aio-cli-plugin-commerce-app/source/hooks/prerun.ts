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

import type { Hook } from "@oclif/core";

const prerun: Hook.Prerun = async function prerun(opts) {
  const id = opts?.Command?.id;

  if (
    id !== "app:build" &&
    id !== "app:deploy" &&
    id !== "app:dev" &&
    id !== "app:run"
  ) {
    return;
  }

  if (id === "app:deploy" && opts.argv.includes("--no-build")) {
    return;
  }

  const { isInProject } = await import("#lib/project");

  if (!(await isInProject(process.cwd()))) {
    return;
  }

  const { runHookCommand } = await import("#lib/command");

  if (id === "app:build" || id === "app:deploy") {
    const { default: PreAppBuild } = await import("#hooks/pre-app-build");
    await runHookCommand(PreAppBuild, this);
    return;
  }

  const { default: PreAppDev } = await import("#hooks/pre-app-dev");
  await runHookCommand(PreAppDev, this);
};

export default prerun;
