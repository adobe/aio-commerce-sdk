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

import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { log, multiselect, note, select, text } from "@clack/prompts";
import { Flags } from "@oclif/core";

import { BaseCommand } from "#base-command";
import { CommandError, ExitCode } from "#command-error";
import { envFilePath, readEnvVariables, writeEnvValue } from "#env-file";
import {
  appConfigError,
  LIB_APP_INSTALL_RANGE,
  loadLibApp,
  readAppConfig,
  requireUsableLibApp,
} from "#lib-app";
import {
  addPackages,
  detectPackageManager,
  findInstalledVersion,
  INSTALLED_MESSAGE,
  installingMessage,
} from "#package-manager";
import { findInitRoot, hasAppConfigFile } from "#project";
import { formatNewFile, ProjectFiles } from "#project-files";
import { answered, canPrompt } from "#prompts";
import { formatList, style } from "#style";
import { editJson } from "#sync/documents";
import { PACKAGE_JSON_PATH } from "#sync/package-json";
import { syncProject } from "#sync/run";

import type { LibApp } from "#lib-app";
import type { ProjectPackageManager } from "#package-manager";

const LIB_APP = "@adobe/aio-commerce-lib-app";
const SDK = "@adobe/aio-commerce-sdk";
const CONFIG_NAME = "app.commerce.config";

const FORMATS = ["ts", "esm", "cjs"] as const;
type Format = (typeof FORMATS)[number];

/** What `init` asks for when the project has no app config. */
type Answers = { domains: string[]; format: Format; name: string };

/** The variables that make aio reload the config after pre-app-build and fail the build when the hook fails. */
const HOOK_VARIABLES = {
  AIO_FAIL_ON_HOOK_ERROR: "pre-app-build",
  AIO_RELOAD_CONFIG_ON_PRE_HOOKS: "pre-app-build",
};

const NEW_PACKAGE_JSON = {
  name: "my-commerce-app",
  private: true,
  version: "1.0.0",
};

const PLACEHOLDER_DESCRIPTION =
  "A custom Adobe Commerce application. Fill description for your app.";

const SPACES = / /gu;

/** The app config file of a format, which also depends on the module type of the package. */
function configFileName(format: Format, isModule: boolean) {
  const extension = {
    cjs: isModule ? "cjs" : "js",
    esm: isModule ? "js" : "mjs",
    ts: "ts",
  }[format];

  return `app.commerce.config.${extension}`;
}

/** The source of an app config file. */
function renderConfig(config: object, format: Format) {
  const value = JSON.stringify(config, null, 2);
  const lines =
    format === "cjs"
      ? [
          `const { defineConfig } = require("${LIB_APP}/config");`,
          "",
          `module.exports = defineConfig(${value});`,
        ]
      : [
          `import { defineConfig } from "${LIB_APP}/config";`,
          "",
          `export default defineConfig(${value});`,
        ];

  return `${lines.join("\n")}\n`;
}

/** An app config with the metadata of `name` and the default value of each domain, at the domain's path. */
function buildConfig(libApp: LibApp, { domains, name }: Answers) {
  const config: Record<string, unknown> = {
    metadata: {
      description: PLACEHOLDER_DESCRIPTION,
      displayName: name,
      id: name.toLowerCase().replace(SPACES, "-"),
      version: "1.0.0",
    },
  };

  const defaults: Record<string, { value: unknown } | undefined> =
    libApp.config.COMMERCE_APP_CONFIG_DOMAIN_DEFAULTS;

  for (const domain of domains) {
    const path = domain.split(".");
    let parent = config;
    for (const key of path.slice(0, -1)) {
      parent[key] ??= {};
      parent = parent[key] as Record<string, unknown>;
    }

    parent[path.at(-1) as string] = defaults[domain]?.value;
  }

  return config;
}

function missingInput(flag: string, what: string) {
  return new CommandError({
    code: "missing-input",
    exitCode: ExitCode.Usage,
    hint: `Pass ${flag}.`,
    message: `The project has no app.commerce.config, and there is no terminal to ask for ${what}.`,
  });
}

/**
 * Creates `package.json` when the project has none.
 * @returns Whether it created the file.
 */
async function ensurePackageJson(root: string) {
  const files = new ProjectFiles(root);
  if (await files.exists(PACKAGE_JSON_PATH)) {
    return false;
  }

  await files.write(
    PACKAGE_JSON_PATH,
    `${JSON.stringify(NEW_PACKAGE_JSON, null, 2)}\n`,
  );
  log.warn("package.json not found. Creating one...");
  await files.commit();
  log.success("Wrote package.json");
  return true;
}

function hasUsableLibApp(root: string) {
  try {
    requireUsableLibApp(root);
    return true;
  } catch {
    return false;
  }
}

async function installLibraries(
  root: string,
  packageManager: ProjectPackageManager,
) {
  const missing = [
    ...((await findInstalledVersion(root, SDK)) === undefined ? [SDK] : []),
    ...(hasUsableLibApp(root) ? [] : [`${LIB_APP}@${LIB_APP_INSTALL_RANGE}`]),
  ];

  if (missing.length > 0) {
    log.step(installingMessage(packageManager, missing));
    addPackages(packageManager, missing, root);
    log.success(INSTALLED_MESSAGE);
  }
}

async function setHookVariables(root: string) {
  const envPath = envFilePath(root);
  const current = (await readEnvVariables(envPath)) ?? {};

  for (const [name, value] of Object.entries(HOOK_VARIABLES)) {
    if (current[name] === undefined) {
      // biome-ignore lint/performance/noAwaitInLoops: each write reads the file the previous one wrote.
      await writeEnvValue(envPath, name, value);
    }
  }
}

export default class Init extends BaseCommand<typeof Init> {
  public static override requiresProject = false;

  public static override summary =
    "Set up an App Management app in the current folder.";

  public static override description =
    `Creates package.json when there is none, installs ${SDK} and ${LIB_APP}, and, when there is no app.commerce.config file, asks for the app's name, the file's format and the features to start with, then writes it. It sets the package's name, description and version from the config's metadata, makes aio reload the config after the pre-app-build hook and fail the build when the hook fails, and runs sync. Without a terminal, pass every answer as a flag.`;

  public static override flags = {
    domain: Flags.string({
      description:
        "A feature to start the app config with, such as webhooks. Repeat it for more.",
      multiple: true,
    }),
    format: Flags.string({
      description:
        "The format of the app config file: TypeScript, an ES module or a CommonJS module.",
      options: [...FORMATS],
    }),
    name: Flags.string({
      description: "The app's display name. Its id is the name in kebab case.",
    }),
  };

  public async run() {
    const root = findInitRoot(process.cwd());
    process.chdir(root);
    if (!(hasAppConfigFile(root) || canPrompt(false))) {
      this.requireAnswerFlags();
    }

    log.step("Initializing app...");

    const packageJsonCreated = await ensurePackageJson(root);
    const packageManager = await detectPackageManager(root);
    await installLibraries(root, packageManager);

    const libApp = loadLibApp(root);
    const configExists = Boolean(
      await libApp.config.resolveCommerceAppConfig(root),
    );
    if (!configExists) {
      await this.writeConfig(root, libApp, packageJsonCreated);
    }

    const { config } = await readAppConfig(libApp, root);
    if (configExists) {
      log.success(`${CONFIG_NAME} found and is valid. Continuing...`);
    }

    const files = new ProjectFiles(root);
    await editJson(files, PACKAGE_JSON_PATH, (pkg) => {
      pkg.name = config.metadata.id;
      pkg.description = config.metadata.description;
      pkg.version = config.metadata.version;
    });
    await files.commit();
    await setHookVariables(root);

    await syncProject(root, {
      report: (message, level) => log[level](message),
    });

    log.success("Initialization complete!");
    note(
      formatList([
        `Review and customize ${CONFIG_NAME}.*`,
        "Build and deploy your app",
      ]),
      "Next steps",
    );
  }

  private async writeConfig(root: string, libApp: LibApp, isNew: boolean) {
    const answers = await this.ask(libApp);
    const config = buildConfig(libApp, answers);
    try {
      libApp.config.validateCommerceAppConfig(config);
    } catch (error) {
      throw appConfigError(error);
    }

    const pkg = JSON.parse(
      await readFile(join(root, PACKAGE_JSON_PATH), "utf8"),
    );
    const name = configFileName(
      answers.format,
      !isNew && pkg.type === "module",
    );
    const path = join(root, name);
    log.info(`Creating ${name}...`);
    await writeFile(
      path,
      await formatNewFile(path, renderConfig(config, answers.format)),
    );
    log.success(`Created ${name}`);
  }

  /**
   * Checks that every answer has its flag, for a run without a terminal to ask in.
   * @throws A {@link CommandError} If an answer has no flag.
   */
  private requireAnswerFlags() {
    const answers = [
      { flag: "--name", value: this.flags.name, what: "the app's name" },
      {
        flag: "--format",
        value: this.flags.format,
        what: "the config file's format",
      },
      {
        flag: "--domain",
        value: this.flags.domain,
        what: "the app's features",
      },
    ];

    const missing = answers.find(({ value }) => value === undefined);
    if (missing) {
      throw missingInput(missing.flag, missing.what);
    }
  }

  /** Takes each answer from its flag, else asks for it. */
  private async ask(libApp: LibApp): Promise<Answers> {
    const defaults = libApp.config.COMMERCE_APP_CONFIG_DOMAIN_DEFAULTS;
    const domainOptions = Object.entries(defaults).map(([value, entry]) => ({
      label: entry?.label ?? value,
      value,
    }));

    const unknown = (this.flags.domain ?? []).filter(
      (domain) => !Object.hasOwn(defaults, domain),
    );
    if (unknown.length > 0) {
      throw new CommandError({
        code: "invalid-usage",
        exitCode: ExitCode.Usage,
        hint: `Use one of: ${domainOptions.map(({ value }) => value).join(", ")}.`,
        message: `The project's ${LIB_APP} has no ${unknown.join(", ")} feature.`,
      });
    }

    let format = this.flags.format as Format | undefined;
    if (format === undefined) {
      format = answered(
        await select<Format>({
          message: "What format do you want to use for the config file?",
          options: [
            { hint: "Recommended", label: "TypeScript", value: "ts" },
            { hint: "ES module", label: "JavaScript", value: "esm" },
            { hint: "CommonJS", label: "JavaScript", value: "cjs" },
          ],
        }),
      );
    }

    let { name } = this.flags;
    if (name === undefined) {
      name = answered(
        await text({
          defaultValue: "My Application",
          message: "What is the name of your app?",
          placeholder: "Application Display Name",
        }),
      );
    }

    let domains = this.flags.domain;
    if (domains === undefined) {
      domains = answered(
        await multiselect({
          message: `What features do you want to add to your app? ${style("gray", "Space to select/deselect, Enter to submit")}`,
          options: domainOptions,
          required: true,
        }),
      );
    }

    return { domains, format, name: name.trim() };
  }
}
