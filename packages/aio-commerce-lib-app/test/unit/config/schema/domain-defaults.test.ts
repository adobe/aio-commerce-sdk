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

import { describe, expect, test } from "vitest";

import { validateCommerceAppConfigDomain } from "#config/lib/validate";
import { COMMERCE_APP_CONFIG_DOMAIN_DEFAULTS } from "#config/schema/domain-defaults";

import type { CommerceAppConfigDomain } from "#config/schema/domains";

describe("COMMERCE_APP_CONFIG_DOMAIN_DEFAULTS", () => {
  test.each(Object.entries(COMMERCE_APP_CONFIG_DOMAIN_DEFAULTS))(
    "the %s default is valid for its domain",
    (domain, { value }) => {
      expect(() =>
        validateCommerceAppConfigDomain(
          value,
          domain as CommerceAppConfigDomain,
        ),
      ).not.toThrow();
    },
  );
});
