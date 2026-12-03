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

import type { Plugin } from "rolldown";

export type SelectiveBundleOptions = {
  /** Packages outside the bundled folders to bundle too. Each name resolves from the package being built. */
  privatePackages?: string[];
};

/**
 * Bundles the code of the packages in the bundled folders and in `privatePackages`, and keeps their third-party
 * dependencies external. Writes `.build/package.json` with the dependencies that survive tree-shaking, and fails the
 * build when their ranges conflict.
 */
export declare function selectiveBundlePlugin(
  options?: SelectiveBundleOptions,
): Plugin;
