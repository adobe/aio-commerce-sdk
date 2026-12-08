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

/**
 * The folders under `source` that hold the plugin's commands, and the topic of each folder's
 * commands. A command is a folder's `index.ts`, and its id is the topic followed by its folder's
 * path. The build, the development entry and the tests read this map.
 */
export const COMMAND_FOLDERS = {
  commands: ["commerce", "app"],
  "instance-commands": ["commerce", "instance"],
} as const;
