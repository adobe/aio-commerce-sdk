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

import { CommerceSdkValidationError } from "@adobe/aio-commerce-lib-core/error";
import {
  setNodeEnv,
  syncImsCredentials,
} from "@aio-commerce-sdk/scripting-utils/env";
import { getProjectRootDirectory } from "@aio-commerce-sdk/scripting-utils/project";
import consola from "consola";

import {
  EXTENSION_POINT_ORDER,
  ensureExtensionPointsOrder,
} from "#commands/common/extension-points";
import { validateRuntimeActionReferences } from "#commands/common/runtime-actions";
import {
  APP_CONFIG_FILE,
  BACKEND_UI_V2_EXTENSION_POINT_ID,
  CONFIGURATION_EXTENSION_POINT_ID,
  EXTENSIBILITY_EXTENSION_POINT_ID,
  INSTALL_YAML_FILE,
} from "#commands/constants";
import { cleanupRemovedExtensions } from "#commands/generate/actions/cleanup";
import { getRuntimeActions } from "#commands/generate/actions/config";
import { TEMPLATES_DIR } from "#commands/generate/actions/constants";
import {
  ensureAppConfig,
  ensureInstallYaml,
  generateActionFiles,
  prepareRuntimeAppConfigModule,
  readExtConfig,
  updateExtConfig,
} from "#commands/generate/actions/lib";
import { run as generateManifest } from "#commands/generate/manifest/main";
import { run as generateSchema } from "#commands/generate/schema/main";
import {
  generateWebSrc,
  prepareWebSourceImportAlias,
} from "#commands/generate/web-src";
import {
  describeOutdatedAioCli,
  getExtConfigPath,
  loadAppManifest,
  setPreAppBuildHookEnv,
} from "#commands/utils";
import { getConfigDomains, hasBackendUiV2Components } from "#config/index";

import type { ExtConfig } from "@aio-commerce-sdk/scripting-utils/yaml/types";

type Extension = "extensibility/1" | "configuration/1" | "backend-ui/2";

/**
 * Runs the pre-app-build hook for the given extension.
 * @param extension - The extension to run the hook for.
 * @param projectRoot - Resolved project root containing extension files.
 * @param templatesDir - Directory containing action templates.
 */
export async function run(
  extension: Extension,
  projectRoot: string,
  templatesDir = TEMPLATES_DIR,
) {
  setPreAppBuildHookEnv(projectRoot);

  if (await ensureExtensionPointsOrder(projectRoot)) {
    consola.warn(
      `The extension points in ${APP_CONFIG_FILE} were reordered (${EXTENSION_POINT_ORDER.join(", ")}) to ensure an upgrade works reliably. This is a one-off change.`,
    );
  }

  const appManifest = await loadAppManifest(projectRoot);
  const domains = getConfigDomains(appManifest);

  const addedTo: string[] = [];
  if (await ensureAppConfig(domains, appManifest, projectRoot)) {
    addedTo.push(APP_CONFIG_FILE);
  }

  if (await ensureInstallYaml(domains, appManifest, projectRoot)) {
    addedTo.push(INSTALL_YAML_FILE);
  }

  if (addedTo.length > 0) {
    const outdatedAioCli = describeOutdatedAioCli(process.env.__OW_USER_AGENT);

    consola.warn(
      [
        `Missing extension entries were added to ${addedTo.join(" and ")}. This build may not use them, so run the build again. This is a one-off change.`,
        outdatedAioCli,
      ]
        .filter(Boolean)
        .join(" "),
    );
  }

  // Only the extensibility/1 hook cleans up. It is always declared, so the cleanup always runs
  // once per build, and it is the last hook, so removing another extension's files cannot
  // affect a build that is still running. Cleaning up from any other hook could not guarantee either.
  if (extension === "extensibility/1") {
    await cleanupRemovedExtensions(domains, appManifest, projectRoot, {
      quiet: true,
    });
  }

  // The runtime config module re-exports the manifest, and every extension point reads it.
  // Extension points can run in any order, so each hook regenerates it to keep it up to date.
  await generateManifest(appManifest, projectRoot);
  await prepareRuntimeAppConfigModule(appManifest, projectRoot);

  if (extension === "extensibility/1") {
    const { doc: extensibilityExtConfig } = await readExtConfig(
      EXTENSIBILITY_EXTENSION_POINT_ID,
      projectRoot,
    );
    const extensibilityConfig = extensibilityExtConfig.toJS() as ExtConfig;

    await validateRuntimeActionReferences(
      { eventing: appManifest.eventing, webhooks: appManifest.webhooks },
      {
        extensionPointId: EXTENSIBILITY_EXTENSION_POINT_ID,
        path: getExtConfigPath(EXTENSIBILITY_EXTENSION_POINT_ID),
        projectRoot,
      },
    );

    await generateActionFiles(
      appManifest,
      getRuntimeActions(extensibilityConfig, "app-management"),
      EXTENSIBILITY_EXTENSION_POINT_ID,
      templatesDir,
      projectRoot,
    );

    consola.info("Syncing IMS credentials...");
    consola.warn(
      "Deprecated: if your actions use AIO_COMMERCE_AUTH_IMS_* inputs for OAuth Server-to-Server " +
        "credentials, replace them with the `include-ims-credentials: true` action annotation. " +
        "This hook still syncs legacy credentials for compatibility; that sync will be removed " +
        "in a future major release.",
    );
    await syncImsCredentials(projectRoot);

    return;
  }

  if (extension === "configuration/1") {
    const { doc: businessConfigExtConfig } = await readExtConfig(
      CONFIGURATION_EXTENSION_POINT_ID,
      projectRoot,
    );

    await generateSchema(appManifest, projectRoot);
    await generateActionFiles(
      appManifest,
      getRuntimeActions(
        businessConfigExtConfig.toJS() as ExtConfig,
        "business-configuration",
      ),
      CONFIGURATION_EXTENSION_POINT_ID,
      templatesDir,
      projectRoot,
    );

    return;
  }

  if (extension === "backend-ui/2") {
    if (hasBackendUiV2Components(appManifest)) {
      await validateRuntimeActionReferences(
        { adminUi: appManifest.adminUi },
        {
          extensionPointId: BACKEND_UI_V2_EXTENSION_POINT_ID,
          path: getExtConfigPath(BACKEND_UI_V2_EXTENSION_POINT_ID),
          projectRoot,
        },
      );

      const extConfig = await updateExtConfig(
        appManifest,
        BACKEND_UI_V2_EXTENSION_POINT_ID,
        projectRoot,
      );

      if (extConfig.operations?.view) {
        await prepareWebSourceImportAlias(extConfig, projectRoot);
        await generateWebSrc(
          extConfig,
          appManifest.metadata.displayName,
          projectRoot,
          templatesDir,
        );

        // Ship React's production build for the deployed web bundle.
        await setNodeEnv("production", projectRoot);
      }
    }
    return;
  }

  throw new Error(`Unsupported extension: ${extension}`);
}

/** Runs the pre-app-build hook */
export async function exec() {
  consola.debug("Running lib-app pre-app-build hook");
  const rawExtension = process.env.EXTENSION;

  try {
    if (!rawExtension) {
      throw new Error("EXTENSION environment variable is not set");
    }

    const projectRoot = await getProjectRootDirectory();
    await run(rawExtension as Extension, projectRoot);
  } catch (error) {
    if (error instanceof CommerceSdkValidationError) {
      consola.error(error.display());
    } else {
      consola.error(error);
    }
    process.exit(1);
  }
}
