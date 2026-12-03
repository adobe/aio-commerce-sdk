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

export const templates = {
  appConfig: APP_CONFIG_ACTION_TEMPLATE,
  association: ASSOCIATION_ACTION_TEMPLATE,
  businessConfig: CONFIG_ACTION_TEMPLATE,
  customScripts: CUSTOM_SCRIPTS_TEMPLATE,
  installation: INSTALLATION_ACTION_TEMPLATE,
  scopeTree: SCOPE_TREE_ACTION_TEMPLATE,
  webSrcApp: WEB_SRC_TEMPLATES["src/app.jsx"],
  webSrcBabelConfig: WEB_SRC_BABEL_CONFIG,
  webSrcIndexCss: WEB_SRC_TEMPLATES["index.css"],
  webSrcIndexHtml: WEB_SRC_TEMPLATES["index.html"],
  webSrcMainPage: WEB_SRC_TEMPLATES["src/pages/main-page.jsx"],
  webSrcWelcome: WEB_SRC_TEMPLATES["src/components/welcome.jsx"],
};

/**
 * Creates a temp file structure for the action templates directory.
 * Use with `withTempFiles` to create an ephemeral templates dir for integration tests.
 */
export function makeTemplateFiles(): Record<string, string> {
  return {
    "admin-ui/web-src/.babelrc": templates.webSrcBabelConfig,
    "admin-ui/web-src/index.css": templates.webSrcIndexCss,
    "admin-ui/web-src/index.html": templates.webSrcIndexHtml,
    "admin-ui/web-src/src/app.jsx": templates.webSrcApp,
    "admin-ui/web-src/src/components/welcome.jsx": templates.webSrcWelcome,
    "admin-ui/web-src/src/pages/main-page.jsx": templates.webSrcMainPage,
    "app-management/app-config.js.template": templates.appConfig,
    "app-management/association.js.template": templates.association,
    "app-management/custom-scripts.js.template": templates.customScripts,
    "app-management/installation.js.template": templates.installation,
    "business-configuration/config.js.template": templates.businessConfig,
    "business-configuration/scope-tree.js.template": templates.scopeTree,
  };
}
