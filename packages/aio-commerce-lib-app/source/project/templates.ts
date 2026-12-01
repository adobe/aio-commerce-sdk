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

import webSrcBabelConfig from "./templates/admin-ui/web-src/.babelrc?raw";
import webSrcIndexCss from "./templates/admin-ui/web-src/index.css?raw";
import webSrcIndexHtml from "./templates/admin-ui/web-src/index.html?raw";
import webSrcApp from "./templates/admin-ui/web-src/src/app.jsx?raw";
import webSrcWelcome from "./templates/admin-ui/web-src/src/components/welcome.jsx?raw";
import webSrcMainPage from "./templates/admin-ui/web-src/src/pages/main-page.jsx?raw";
import appConfigAction from "./templates/app-management/app-config.js.template?raw";
import associationAction from "./templates/app-management/association.js.template?raw";
import customScripts from "./templates/app-management/custom-scripts.js.template?raw";
import installationAction from "./templates/app-management/installation.js.template?raw";
import configAction from "./templates/business-configuration/config.js.template?raw";
import scopeTreeAction from "./templates/business-configuration/scope-tree.js.template?raw";

/** The action templates, by action name. */
export const ACTION_TEMPLATES = {
  "app-config": appConfigAction,
  association: associationAction,
  config: configAction,
  installation: installationAction,
  "scope-tree": scopeTreeAction,
};

export const CUSTOM_SCRIPTS_TEMPLATE = customScripts;

/** The web-src scaffold templates, by path relative to the web-src folder. */
export const WEB_SRC_TEMPLATES = {
  "index.css": webSrcIndexCss,
  "index.html": webSrcIndexHtml,
  "src/app.jsx": webSrcApp,
  "src/components/welcome.jsx": webSrcWelcome,
  "src/pages/main-page.jsx": webSrcMainPage,
};

export const WEB_SRC_BABEL_CONFIG = webSrcBabelConfig;
