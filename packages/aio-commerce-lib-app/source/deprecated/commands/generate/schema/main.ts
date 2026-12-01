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

import { execSync } from "node:child_process";
import { access, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { CommerceSdkValidationError } from "@adobe/aio-commerce-lib-core/error";
import { touch } from "@aio-commerce-sdk/scripting-utils/filesystem";
import {
  detectPackageManager,
  getExecCommand,
  getProjectRootDirectory,
  makeOutputDirFor,
} from "@aio-commerce-sdk/scripting-utils/project";
import { consola } from "consola";
import { stringify } from "safe-stable-stringify";

import { hasBusinessConfigSchema } from "#config/index";
import {
  CONFIG_SCHEMA_FILE_NAME,
  CONFIGURATION_EXTENSION_POINT_ID,
} from "#deprecated/commands/constants";
import {
  getGeneratedDir,
  getSchemaPath,
  hasDynamicAppConfig,
  loadAppManifest,
} from "#deprecated/commands/utils";

import type { CommerceAppConfigOutputModel } from "#config/schema/app";

/**
 * Generates the business configuration schema and prepares encryption when needed.
 * @param appConfig - Validated app configuration containing the schema.
 * @param projectRoot - Resolved project root where schema files are managed.
 */
export async function run(
  appConfig: CommerceAppConfigOutputModel,
  projectRoot: string,
) {
  if (!hasBusinessConfigSchema(appConfig)) {
    consola.debug(
      "Business configuration schema not found in application configuration. Nothing to do.",
    );

    return;
  }

  const envPath = join(projectRoot, ".env");

  // Ensure .env file exists to avoid failing when loading it.
  await touch(envPath);
  process.loadEnvFile(envPath);

  const hasPasswordFields = appConfig.businessConfig.schema.some(
    (field) => field.type === "password",
  );

  if (hasPasswordFields) {
    const packageExec = getExecCommand(await detectPackageManager(projectRoot));
    const hasEncryptionKey =
      "AIO_COMMERCE_CONFIG_ENCRYPTION_KEY" in process.env &&
      String(process.env.AIO_COMMERCE_CONFIG_ENCRYPTION_KEY).trim().length > 0;

    if (hasEncryptionKey) {
      execSync(`${packageExec} aio-commerce-lib-config encryption validate`);
    } else {
      execSync(`${packageExec} aio-commerce-lib-config encryption setup`);
    }
  }

  // When dynamic, the generated `config` action sources its schema directly from
  // the app manifest module. Skip emitting a separate schema file and clean up
  // any stale JSON from a previous static run.
  if (hasDynamicAppConfig(appConfig)) {
    const stalePath = join(projectRoot, getSchemaPath());
    const staleExists = await access(stalePath).then(
      () => true,
      () => false,
    );

    if (staleExists) {
      await rm(stalePath, { force: true });
      consola.success(`Removed stale ${CONFIG_SCHEMA_FILE_NAME}`);
    }

    return;
  }

  consola.info("Generating configuration schema...");
  const outputDir = await makeOutputDirFor(
    getGeneratedDir(CONFIGURATION_EXTENSION_POINT_ID),
    projectRoot,
  );

  const contents = stringify(appConfig.businessConfig.schema, null, 2);
  const schemaPath = join(outputDir, CONFIG_SCHEMA_FILE_NAME);
  await writeFile(schemaPath, contents, "utf-8");

  consola.success(`Generated ${CONFIG_SCHEMA_FILE_NAME}\n`);
}

/** Run the generate schema command */
export async function exec() {
  try {
    const projectRoot = await getProjectRootDirectory();
    const config = await loadAppManifest(projectRoot);
    await run(config, projectRoot);
  } catch (error) {
    if (error instanceof CommerceSdkValidationError) {
      consola.error(error.display());
    } else {
      consola.error(error);
    }
    process.exit(1);
  }
}
