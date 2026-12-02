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
  createAssociation,
  previewAssociation,
} from "#api/association/endpoints";
import {
  deleteExtension,
  getAllExtensions,
  getExtensionById,
  syncExtensionScopes,
  updateExtension,
} from "#api/extensions/endpoints";
import {
  followInstallationRun,
  getInstallationRun,
  previewInstallation,
  startInstallation,
  syncInstallationRun,
} from "#api/installation/endpoints";
import {
  followUninstallationRun,
  getUninstallationRun,
  previewUninstallation,
  startUninstallation,
  syncUninstallationRun,
} from "#api/uninstallation/endpoints";
import {
  followUpgradeRun,
  getLatestUpgradeRun,
  getUpgradeRun,
  previewUpgrade,
  startUpgrade,
  syncUpgradeRun,
} from "#api/upgrades/endpoints";
import { getWorkspaceExtension } from "#api/workspaces/endpoints";
import { CamsHttpClient } from "#lib/http-client";

import type {
  CamsHttpClientConfig,
  CamsHttpClientParams,
  CommerceInstance,
} from "#lib/http-client";

/** The parameters to build a CAMS API client for the workspace operations. */
export type CamsWorkspaceApiClientParams = Omit<
  CamsHttpClientParams,
  "config"
> & {
  config?: Omit<CamsHttpClientConfig, "commerceInstance">;
};

/** The parameters to build a CAMS API client for the operations on a Commerce instance. */
export type CamsInstanceApiClientParams = Omit<
  CamsHttpClientParams,
  "config"
> & {
  config: CamsHttpClientConfig & { commerceInstance: CommerceInstance };
};

/**
 * Creates a CAMS API client for the workspace operations, which send no Commerce instance headers.
 *
 * @param params - The parameters to build the HTTP client that will communicate with CAMS.
 */
export function createCamsWorkspaceApiClient(
  params: CamsWorkspaceApiClientParams,
) {
  const httpClient = new CamsHttpClient(params);

  return {
    getWorkspaceExtension: getWorkspaceExtension.bind(undefined, httpClient),
  };
}

/**
 * A CAMS API client for the workspace operations.
 *
 * @see {@link createCamsWorkspaceApiClient}
 */
export type CamsWorkspaceApiClient = ReturnType<
  typeof createCamsWorkspaceApiClient
>;

/**
 * Creates a CAMS API client for the operations on the extensions of a Commerce instance, which send
 * the Commerce instance headers.
 *
 * @param params - The parameters to build the HTTP client that will communicate with CAMS.
 */
export function createCamsInstanceApiClient(
  params: CamsInstanceApiClientParams,
) {
  const httpClient = new CamsHttpClient(params);

  return {
    createAssociation: createAssociation.bind(undefined, httpClient),
    deleteExtension: deleteExtension.bind(undefined, httpClient),
    followInstallationRun: followInstallationRun.bind(undefined, httpClient),
    followUninstallationRun: followUninstallationRun.bind(
      undefined,
      httpClient,
    ),
    followUpgradeRun: followUpgradeRun.bind(undefined, httpClient),
    getAllExtensions: getAllExtensions.bind(undefined, httpClient),
    getExtensionById: getExtensionById.bind(undefined, httpClient),
    getInstallationRun: getInstallationRun.bind(undefined, httpClient),
    getLatestUpgradeRun: getLatestUpgradeRun.bind(undefined, httpClient),
    getUninstallationRun: getUninstallationRun.bind(undefined, httpClient),
    getUpgradeRun: getUpgradeRun.bind(undefined, httpClient),
    previewAssociation: previewAssociation.bind(undefined, httpClient),
    previewInstallation: previewInstallation.bind(undefined, httpClient),
    previewUninstallation: previewUninstallation.bind(undefined, httpClient),
    previewUpgrade: previewUpgrade.bind(undefined, httpClient),
    startInstallation: startInstallation.bind(undefined, httpClient),
    startUninstallation: startUninstallation.bind(undefined, httpClient),
    startUpgrade: startUpgrade.bind(undefined, httpClient),
    syncExtensionScopes: syncExtensionScopes.bind(undefined, httpClient),
    syncInstallationRun: syncInstallationRun.bind(undefined, httpClient),
    syncUninstallationRun: syncUninstallationRun.bind(undefined, httpClient),
    syncUpgradeRun: syncUpgradeRun.bind(undefined, httpClient),
    updateExtension: updateExtension.bind(undefined, httpClient),
  };
}

/**
 * A CAMS API client for the operations on the extensions of a Commerce instance.
 *
 * @see {@link createCamsInstanceApiClient}
 */
export type CamsInstanceApiClient = ReturnType<
  typeof createCamsInstanceApiClient
>;
