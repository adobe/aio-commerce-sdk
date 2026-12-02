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

import { renameSync, writeFileSync } from "node:fs";

// Stands in for the plugin's binary as the detached watcher: it writes the arguments and the
// environment it got to the file that WATCHER_RECORD names, then exits.
const record = process.env.WATCHER_RECORD;
const launch = { args: process.argv.slice(2), env: process.env };

writeFileSync(`${record}.tmp`, JSON.stringify(launch));
renameSync(`${record}.tmp`, record);
