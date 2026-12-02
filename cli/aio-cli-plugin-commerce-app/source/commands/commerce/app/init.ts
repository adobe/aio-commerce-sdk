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

import { writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { styleText } from "node:util";

import {
  readEnvFile,
  writeEnvValues,
} from "@aio-commerce-sdk/scripting-utils/env";
import {
  detectPackageManager,
  getInstalledPackageVersion,
} from "@aio-commerce-sdk/scripting-utils/project";
import { multiselect, note, select, text } from "@clack/prompts";
import { Flags } from "@oclif/core";
import { set } from "es-toolkit/compat";

import { BaseCommand } from "#base/command";
import { CommandError, ExitCode } from "#base/error";
import { answered, canPrompt } from "#output/prompts";
import { formatTree } from "#output/style";
import {
  APP_CONFIG_FORMATS,
  appConfigFileName,
  appId,
  renameApp,
  renderAppConfig,
} from "#project/app-config-file";
import { formatNewFile, ProjectFiles, readPackageJson } from "#project/files";
import {
  appConfigError,
  findAppConfigFile,
  LIB_APP,
  LIB_APP_INSTALL_RANGE,
  loadLibApp,
  readAppConfig,
  requireUsableLibApp,
} from "#project/lib-app";
import {
  addPackages,
  INSTALLED_MESSAGE,
  installDeclared,
  installingMessage,
} from "#project/package-manager";
import { findInitRoot } from "#project/root";
import {
  loadTemplateCatalog,
  prepareTemplate,
  resolveTemplate,
  TEMPLATE_GROUPS,
  templateUrl,
} from "#project/templates";
import { editJson } from "#sync/documents";
import { PACKAGE_JSON_PATH } from "#sync/package-json";
import { syncProject } from "#sync/run";

import type { PackageManager } from "@aio-commerce-sdk/scripting-utils/project";
import type { Output } from "#output/streams";
import type { AppConfigFormat } from "#project/app-config-file";
import type { AppConfig, LibApp } from "#project/lib-app";
import type { Template, TemplateSource } from "#project/templates";

const SDK = "@adobe/aio-commerce-sdk";
const CONFIG_NAME = "app.commerce.config";

/** What `init` asks for when the project has no app config. */
type Answers = { domains: string[]; format: AppConfigFormat; name: string };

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

/** An app config with the metadata of `name` and the default value of each domain, at the domain's path. */
function buildConfig(libApp: LibApp, { domains, name }: Answers) {
  const config: Record<string, unknown> = {
    metadata: {
      description: PLACEHOLDER_DESCRIPTION,
      displayName: name,
      id: appId(name),
      version: "1.0.0",
    },
  };

  const defaults: Record<string, { value: unknown } | undefined> =
    libApp.config.COMMERCE_APP_CONFIG_DOMAIN_DEFAULTS;

  for (const domain of domains) {
    set(config, domain.split("."), defaults[domain]?.value);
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

/** The app config file that the project's lib-app finds from `dir`, or `undefined` when there is none or lib-app isn't installed yet. */
async function findConfigBeforeInstall(dir: string) {
  try {
    return await findAppConfigFile(dir);
  } catch (error) {
    if (
      error instanceof CommandError &&
      error.code === "lib-app-not-installed"
    ) {
      return;
    }

    throw error;
  }
}

async function setHookVariables(root: string) {
  const envPath = join(root, ".env");
  const current = (await readEnvFile(envPath)) ?? {};

  await writeEnvValues(
    envPath,
    Object.fromEntries(
      Object.entries(HOOK_VARIABLES).filter(
        ([name]) => current[name] === undefined,
      ),
    ),
  );
}

/** Sets the package's name, description and version from the app config, sets the hook variables and runs sync. */
async function finishInit(root: string, config: AppConfig, output: Output) {
  const { log } = output;
  const files = new ProjectFiles(root);

  await editJson(files, PACKAGE_JSON_PATH, (pkg) => {
    pkg.name = config.metadata.id;
    pkg.description = config.metadata.description;
    pkg.version = config.metadata.version;
  });

  await files.commit();
  await setHookVariables(root);

  await syncProject(root, { log });
  log.success("Initialization complete!");

  note(
    formatTree([
      `Review and customize ${CONFIG_NAME}.*`,
      "Build and deploy your app",
    ]),
    "Next steps",
    { output: output.stdout },
  );
}

/**
 * Creates `package.json` when the project has none.
 * @returns Whether it created the file.
 */
async function ensurePackageJson(root: string, log: Output["log"]) {
  const files = new ProjectFiles(root);

  if (await files.exists(PACKAGE_JSON_PATH)) {
    return false;
  }

  await files.write(
    PACKAGE_JSON_PATH,
    `${JSON.stringify(NEW_PACKAGE_JSON, null, 2)}\n`,
  );

  log.warn.tight("package.json not found. Creating one...");

  await files.commit();
  log.success.tight("Wrote package.json");

  return true;
}

async function installLibraries(
  root: string,
  packageManager: PackageManager,
  log: Output["log"],
) {
  const missing =
    (await getInstalledPackageVersion(SDK, root)) === null ? [SDK] : [];

  try {
    requireUsableLibApp(root);
  } catch {
    missing.push(`${LIB_APP}@${LIB_APP_INSTALL_RANGE}`);
  }

  if (missing.length > 0) {
    log.step(installingMessage(packageManager, missing));

    await addPackages(packageManager, missing, root);
    log.success(INSTALLED_MESSAGE);
  }
}

export default class Init extends BaseCommand<typeof Init> {
  public static override requiresProject = false;
  public static override summary =
    "Set up an App Management app in the current folder.";

  public static override description =
    `Creates package.json when there is none, installs ${SDK} and ${LIB_APP}, and, when there is no app.commerce.config file, asks for the app's name, the file's format and the features to start with, then writes it. With --template, it starts instead from an App Management starter kit, sample or reference app: it downloads it into the current folder, which must not be in an app project or have any of its files, installs its dependencies and sets the app's name in its config. Then it sets the package's name, description and version from the config's metadata, makes aio reload the config after the pre-app-build hook and fail the build when the hook fails, and runs sync. Without a terminal, pass every answer as a flag.`;

  public static override flags = {
    domain: Flags.string({
      description:
        "A feature to start the app config with, such as webhooks. Repeat it for more.",
      multiple: true,
    }),
    format: Flags.option({
      description:
        "The format of the app config file: TypeScript, an ES module or a CommonJS module.",
      options: APP_CONFIG_FORMATS,
    })(),
    name: Flags.string({
      description: "The app's display name. Its id is the name in kebab case.",
    }),
    template: Flags.string({
      description:
        "The starter kit, sample or reference app to start from: a name of the list, such as payment-method, or github:<owner>/<repo>/<path> for a folder of any GitHub repository. Add #<ref> to either for a branch, tag or commit instead of the default branch. Without it, a terminal offers the list.",
      exclusive: ["domain", "format"],
    }),
  };

  public async run() {
    const template = await this.chooseTemplate();

    if (template) {
      await this.initFromTemplate(template);
      return;
    }

    const root = await findInitRoot(process.cwd());
    process.chdir(root);

    const { log } = this.output;
    log.step("Initializing app...");

    const packageJsonCreated = await ensurePackageJson(root, log);
    const packageManager = await detectPackageManager(root);
    await installLibraries(root, packageManager, log);

    const libApp = loadLibApp(root);
    const configExists = Boolean(
      await libApp.config.resolveCommerceAppConfig(root),
    );

    if (!configExists) {
      if (!canPrompt(this.output, false)) {
        this.requireAnswerFlags();
      }

      await this.writeConfig(root, libApp, packageJsonCreated);
    }

    const { config } = await readAppConfig(libApp, root);

    if (configExists) {
      log.success.tight(`${CONFIG_NAME} found and is valid. Continuing...`);
    }

    await finishInit(root, config, this.output);
  }

  /**
   * The template that `--template` names, else on a terminal in a folder without an app the one
   * the user picks, or `undefined` to start from scratch.
   */
  private async chooseTemplate() {
    const { domain, format, template } = this.flags;

    if (template !== undefined) {
      return await resolveTemplate(template, this.logger);
    }

    if (
      domain !== undefined ||
      format ||
      (await findConfigBeforeInstall(process.cwd())) !== undefined ||
      !canPrompt(this.output, false)
    ) {
      return;
    }

    const start = answered(
      await select({
        message: "How do you want to start?",
        output: this.output.stdout,
        options: [
          {
            hint: "Pick the config file's format and features",
            label: "From scratch",
            value: "scratch",
          },
          ...TEMPLATE_GROUPS,
        ],
      }),
    );

    if (start === "scratch") {
      return;
    }

    const catalog = await loadTemplateCatalog(this.logger);
    return answered(
      await select<Template>({
        message: "Which one do you want to start from?",
        output: this.output.stdout,
        options: catalog
          .filter(({ group }) => group === start)
          .map((entry) => ({
            hint: entry.description,
            label: entry.name,
            value: entry,
          })),
      }),
    );
  }

  /** Downloads the template into the current folder, installs its dependencies, names the app and finishes the init. */
  private async initFromTemplate(template: TemplateSource) {
    const root = process.cwd();
    const existingConfig = await findConfigBeforeInstall(root);

    if (existingConfig !== undefined) {
      throw new CommandError({
        code: "project-exists",
        hint: "Run `aio commerce app init` without --template to finish setting up that project, or run the command in a folder outside it.",
        message: `${dirname(existingConfig)} is already an app project, with an ${CONFIG_NAME} file.`,
      });
    }

    if (this.flags.name === undefined && !canPrompt(this.output, false)) {
      throw missingInput("--name", "the app's name");
    }

    const name = await this.askName();
    const { log } = this.output;

    log.step(`Initializing app from the ${template.name} template...`);

    const writeTemplate = await prepareTemplate(template, root);
    const count = await writeTemplate();

    log.success.tight(`Copied ${count} file(s) from ${templateUrl(template)}`);

    const packageManager = await detectPackageManager(root);
    log.step.tight(
      `Installing the template's dependencies with ${packageManager}...`,
    );

    await installDeclared(packageManager, root);
    log.success.tight(INSTALLED_MESSAGE);

    const configFile = await findAppConfigFile(root);

    if (!(configFile !== undefined && (await renameApp(configFile, name)))) {
      log.warn.tight(
        `Could not set the app's name in ${CONFIG_NAME}. Set metadata.displayName and metadata.id in it yourself.`,
      );
    }

    const { config } = await readAppConfig(loadLibApp(root), root);
    await finishInit(root, config, this.output);
  }

  private async writeConfig(root: string, libApp: LibApp, isNew: boolean) {
    const answers = await this.ask(libApp);
    const config = buildConfig(libApp, answers);

    try {
      libApp.config.validateCommerceAppConfig(config);
    } catch (error) {
      throw appConfigError(error);
    }

    const pkg = await readPackageJson(root);
    const name = appConfigFileName(
      answers.format,
      !isNew && pkg?.type === "module",
    );

    const path = join(root, name);
    const { log } = this.output;

    log.info.tight(`Creating ${name}...`);
    await writeFile(
      path,
      await formatNewFile(path, renderAppConfig(config, answers.format)),
    );

    log.success.tight(`Created ${name}`);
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
  private async ask(libApp: LibApp) {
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

    const format =
      this.flags.format ??
      answered(
        await select<AppConfigFormat>({
          message: "What format do you want to use for the config file?",
          output: this.output.stdout,
          options: [
            { hint: "Recommended", label: "TypeScript", value: "ts" },
            { hint: "ES module", label: "JavaScript", value: "esm" },
            { hint: "CommonJS", label: "JavaScript", value: "cjs" },
          ],
        }),
      );

    const name = await this.askName();
    const domains =
      this.flags.domain ??
      answered(
        await multiselect({
          message: `What features do you want to add to your app? ${styleText("gray", "Space to select/deselect, Enter to submit")}`,
          options: domainOptions,
          output: this.output.stdout,
          required: true,
        }),
      );

    return { domains, format, name } satisfies Answers;
  }

  /** The app's name from `--name`, else from a prompt. */
  private async askName() {
    const name =
      this.flags.name ??
      answered(
        await text({
          defaultValue: "My Application",
          message: "What is the name of your app?",
          output: this.output.stdout,
          placeholder: "Application Display Name",
        }),
      );

    return name.trim();
  }
}
