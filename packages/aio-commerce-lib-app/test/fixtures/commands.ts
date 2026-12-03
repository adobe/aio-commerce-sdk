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

import {
  APP_CONFIG_ACTION_TEMPLATE,
  ASSOCIATION_ACTION_TEMPLATE,
  CONFIG_ACTION_TEMPLATE,
  CUSTOM_SCRIPTS_TEMPLATE,
  INSTALLATION_ACTION_TEMPLATE,
  SCOPE_TREE_ACTION_TEMPLATE,
  WEB_SRC_BABEL_CONFIG,
  WEB_SRC_TEMPLATES,
} from "#project/templates";

/**
 * Creates a temp file structure for the action templates directory.
 * Use with `withTempFiles` to create an ephemeral templates dir for integration tests.
 */
export function makeTemplateFiles(): Record<string, string> {
  return {
    "admin-ui/web-src/.babelrc": WEB_SRC_BABEL_CONFIG,
    "admin-ui/web-src/index.css": WEB_SRC_TEMPLATES["index.css"],
    "admin-ui/web-src/index.html": WEB_SRC_TEMPLATES["index.html"],
    "admin-ui/web-src/src/app.jsx": WEB_SRC_TEMPLATES["src/app.jsx"],
    "admin-ui/web-src/src/components/welcome.jsx":
      WEB_SRC_TEMPLATES["src/components/welcome.jsx"],
    "admin-ui/web-src/src/pages/main-page.jsx":
      WEB_SRC_TEMPLATES["src/pages/main-page.jsx"],
    "app-management/app-config.js.template": APP_CONFIG_ACTION_TEMPLATE,
    "app-management/association.js.template": ASSOCIATION_ACTION_TEMPLATE,
    "app-management/custom-scripts.js.template": CUSTOM_SCRIPTS_TEMPLATE,
    "app-management/installation.js.template": INSTALLATION_ACTION_TEMPLATE,
    "business-configuration/config.js.template": CONFIG_ACTION_TEMPLATE,
    "business-configuration/scope-tree.js.template": SCOPE_TREE_ACTION_TEMPLATE,
  };
}
