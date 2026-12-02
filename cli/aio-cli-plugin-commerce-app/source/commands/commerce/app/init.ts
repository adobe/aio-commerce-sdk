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

import { existsSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { styleText } from "node:util";

import {
  readEnvFile,
  writeEnvValues,
} from "@aio-commerce-sdk/scripting-utils/env";
import {
  detectPackageManager,
  findUp,
  getProjectInstallCommand,
} from "@aio-commerce-sdk/scripting-utils/project";
import { multiselect, note, select, text } from "@clack/prompts";
import { Flags } from "@oclif/core";

import { BaseCommand } from "#base/command";
import { CommandError, ExitCode } from "#base/error";
import { answerOrExit, canPrompt } from "#output/prompts";
import { formatTree } from "#output/style";
import {
  APP_CONFIG_FORMATS,
  appConfigDomains,
  createAppConfig,
  readAppConfig,
  renameApp,
} from "#project/app-config-file";
import { ProjectFiles, writeChanges } from "#project/files";
import { LIB_APP, SDK } from "#project/lib-app";
import { installLibraries, runPackageManager } from "#project/package-manager";
import { findAppConfigFile } from "#project/root";
import {
  copyTemplate,
  loadTemplateCatalog,
  resolveTemplate,
  TEMPLATE_GROUPS,
} from "#project/templates";
import { syncProject } from "#sync/sync";

import type { Output } from "#output/streams";
import type { AppConfigFormat } from "#project/app-config-file";
import type { Template, TemplateSource } from "#project/templates";

const CONFIG_NAME = "app.commerce.config";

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

function missingInput(flag: string, what: string) {
  return new CommandError({
    code: "missing-input",
    exitCode: ExitCode.Usage,
    hint: `Pass ${flag}.`,
    message: `The project has no app.commerce.config, and there is no terminal to ask for ${what}.`,
  });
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

/** Sets the package's name, description and version from the app's metadata, sets the hook variables and runs sync. */
async function finishInit(
  root: string,
  metadata: { description: string; id: string; version: string },
  output: Output,
) {
  const { log } = output;
  const files = new ProjectFiles(root);

  await files.editPackageJson((pkg) => {
    pkg.name = metadata.id;
    pkg.description = metadata.description;
    pkg.version = metadata.version;
  });

  await writeChanges(root, files.changes());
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

/** Creates `package.json` when the project has none. */
async function ensurePackageJson(root: string, log: Output["log"]) {
  const path = join(root, "package.json");

  if (existsSync(path)) {
    return;
  }

  log.warn.tight("package.json not found. Creating one...");
  await writeFile(path, `${JSON.stringify(NEW_PACKAGE_JSON, null, 2)}\n`);
  log.success.tight("Wrote package.json");
}

export default class Init extends BaseCommand<typeof Init> {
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

  protected override readonly requiresProject = false;

  public async run() {
    const template = await this.chooseTemplate();

    if (template) {
      await this.initFromTemplate(template);
      return;
    }

    const packageJson = await findUp("package.json", { cwd: process.cwd() });
    const root =
      packageJson === undefined ? process.cwd() : dirname(packageJson);
    process.chdir(root);

    const { log } = this.output;
    log.step("Initializing app...");

    await ensurePackageJson(root, log);
    await installLibraries(root, log);
    const configFile = await findAppConfigFile(root);

    if (configFile === null) {
      const domains = appConfigDomains(root);

      if (!canPrompt(this.output)) {
        this.requireAnswerFlags();
      }

      await createAppConfig(root, await this.ask(domains), log);
    }

    const config = await readAppConfig(root);

    // Reported only once readAppConfig has validated the file.
    if (configFile !== null) {
      log.success.tight(`${CONFIG_NAME} found and is valid. Continuing...`);
    }

    await finishInit(root, config.metadata, this.output);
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
      (await findAppConfigFile(process.cwd())) !== null ||
      !canPrompt(this.output)
    ) {
      return;
    }

    const start = answerOrExit(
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
    return answerOrExit(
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
    const existingConfig = await findAppConfigFile(root);

    if (existingConfig !== null) {
      throw new CommandError({
        code: "project-exists",
        hint: "Run `aio commerce app init` without --template to finish setting up that project, or run the command in a folder outside it.",
        message: `${dirname(existingConfig)} is already an app project, with an ${CONFIG_NAME} file.`,
      });
    }

    if (this.flags.name === undefined && !canPrompt(this.output)) {
      throw missingInput("--name", "the app's name");
    }

    const name = await this.askName();
    const { log } = this.output;

    log.step(`Initializing app from the ${template.name} template...`);
    const { count, url } = await copyTemplate(template, root);
    log.success.tight(`Copied ${count} file(s) from ${url}`);

    const packageManager = await detectPackageManager(root);
    log.step.tight(
      `Installing the template's dependencies with ${packageManager}...`,
    );
    await runPackageManager(getProjectInstallCommand(packageManager), root);
    log.success.tight("Dependencies installed successfully");

    if (!(await renameApp(root, name))) {
      log.warn.tight(
        `Could not set the app's name in ${CONFIG_NAME}. Set metadata.displayName and metadata.id in it yourself.`,
      );
    }

    const config = await readAppConfig(root);
    await finishInit(root, config.metadata, this.output);
  }

  /**
   * Checks that every answer has its flag, for a run without a terminal to ask in.
   *
   * @throws A {@link CommandError} If an answer has no flag.
   */
  private requireAnswerFlags() {
    if (this.flags.name === undefined) {
      throw missingInput("--name", "the app's name");
    }

    if (this.flags.format === undefined) {
      throw missingInput("--format", "the config file's format");
    }

    if (this.flags.domain === undefined) {
      throw missingInput("--domain", "the app's features");
    }
  }

  /**
   * Takes each answer from its flag, else asks for it.
   *
   * @param domainOptions - The features the project's lib-app offers.
   * @throws A {@link CommandError} If `--domain` names a feature lib-app doesn't offer.
   */
  private async ask(domainOptions: { label: string; value: string }[]) {
    const unknown = (this.flags.domain ?? []).filter(
      (domain) => !domainOptions.some(({ value }) => value === domain),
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
      answerOrExit(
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
      answerOrExit(
        await multiselect({
          message: `What features do you want to add to your app? ${styleText("gray", "Space to select/deselect, Enter to submit")}`,
          options: domainOptions,
          output: this.output.stdout,
          required: true,
        }),
      );

    return { domains, format, name };
  }

  /** The app's name from `--name`, else from a prompt. */
  private async askName() {
    const name =
      this.flags.name ??
      answerOrExit(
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
