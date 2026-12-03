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

/** Options for {@link selectiveBundlePlugin}. */
export type SelectiveBundleOptions = {
  /** Names of packages outside the workspace's bundled folders to bundle the same way, resolved from the package being built. */
  privatePackages?: string[];
};

/**
 * Rolldown plugin that bundles the source of the workspace's private packages (and of the packages listed in
 * `privatePackages`) while externalizing their third-party dependencies. After tree-shaking, it writes an enriched
 * `package.json` to `.build/` that declares the surviving dependencies, with ranges reconciled across the packages
 * that declare them.
 */
export declare function selectiveBundlePlugin(
  options?: SelectiveBundleOptions,
): Plugin;
