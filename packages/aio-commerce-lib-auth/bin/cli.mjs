#!/usr/bin/env node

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

const NO_CLI = "@adobe/aio-commerce-lib-auth 2 has no CLI.";
const ANNOTATION =
  "Add include-ims-credentials: true to the annotations of each action that needs the OAuth Server-to-Server credentials.";

const [command] = process.argv.slice(2);
const isHelp =
  command === undefined || ["help", "-h", "--help"].includes(command);

if (command === "sync-ims-credentials") {
  console.error(
    [
      `aio-commerce-lib-auth sync-ims-credentials did nothing. ${NO_CLI}`,
      ANNOTATION,
    ].join("\n"),
  );
  process.exitCode = 1;
} else {
  console.error(
    [
      `${NO_CLI} aio-commerce-lib-auth sync-ims-credentials has no replacement command.`,
      ANNOTATION,
    ].join("\n"),
  );
  process.exitCode = isHelp ? 0 : 1;
}
