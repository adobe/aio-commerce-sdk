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

import { Flags } from "@oclif/core";

import { BaseCommand } from "#base/command";
import { CommandError } from "#base/error";

/**
 * A command with `--json` that fails the way `--fail` says.
 *
 * The base command's error document is checked through it, and a `--fail` value outside the
 * options checks the document of an invalid usage.
 */
export class FailingJsonCommand extends BaseCommand<typeof FailingJsonCommand> {
  public static override enableJsonFlag = true;

  public static override flags = {
    fail: Flags.option({
      options: ["command-error", "unexpected-error"] as const,
    })({ required: true }),
  };

  public run(): Promise<void> {
    if (this.flags.fail === "command-error") {
      throw new CommandError({
        code: "not-associated",
        hint: "Run `aio commerce app associate` first.",
        message: "The workspace is not associated with an instance.",
      });
    }

    throw new Error("Something broke.");
  }
}
