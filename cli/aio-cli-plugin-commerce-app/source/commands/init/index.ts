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

import { dirname } from "node:path";
import { styleText } from "node:util";

import {
  detectPackageManager,
  findNearestPackageJson,
  getProjectInstallCommand,
} from "@aio-commerce-sdk/scripting-utils/project";
import { multiselect, select, text } from "@clack/prompts";
import { Flags } from "@oclif/core";

import { BaseCommand } from "#lib/command";
import { CommandError, EXIT_CODES } from "#lib/errors";
import { answerOrExit, canPrompt } from "#lib/output/prompts";
import {
  DEPENDENCIES_INSTALLED,
  installLibraries,
  runPackageManager,
} from "#lib/packages";
import {
  findAppConfigFile,
  LIB_APP,
  loadLibApp,
  readAppConfig,
  requireAppConfigFile,
  SDK,
} from "#lib/project";

import {
  APP_CONFIG_FORMATS,
  CONFIG_NAME,
  createAppConfig,
  listAppConfigDomains,
  renameApp,
} from "./config";
import { createMissingInputError } from "./errors";
import { ensurePackageJson, finishInit } from "./setup";
import {
  copyTemplate,
  loadTemplateCatalog,
  resolveTemplate,
  TEMPLATE_GROUPS,
} from "./templates";

import type { AppConfigFormat } from "./config";
import type { Template, TemplateSource } from "./templates";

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

    const packageJson = await findNearestPackageJson();
    const root = packageJson === null ? process.cwd() : dirname(packageJson);
    process.chdir(root);

    const { log } = this.output;
    log.step("Initializing app...");

    await ensurePackageJson(root, log);
    await installLibraries(root, log);
    const configFile = await findAppConfigFile(root);

    if (configFile === null) {
      const { config: libAppConfig } = loadLibApp(root);
      const domains = listAppConfigDomains(libAppConfig);

      if (!canPrompt(this.output)) {
        this.requireAnswerFlags();
      }

      await createAppConfig(root, libAppConfig, await this.ask(domains), log);
    }

    const config = await readAppConfig(root);

    if (configFile !== null) {
      log.success.tight(`${CONFIG_NAME} found and is valid. Continuing...`);
    }

    await finishInit(root, config.metadata, this.output);
  }

  /**
   * Picks the template: the one `--template` names, else on a terminal outside an app project the
   * one the user picks.
   *
   * @returns The template, or `undefined` to start from scratch.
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

  /**
   * Downloads the template into the current folder, installs its dependencies, names the app and
   * finishes the init.
   *
   * @param template - The template to start from.
   *
   * @throws A {@link CommandError} If the folder is in an app project, there is no name and no
   * terminal, the template can't be copied, or its dependencies can't be installed.
   */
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
      throw createMissingInputError("--name", "the app's name");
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
    log.success.tight(DEPENDENCIES_INSTALLED);
    const configFile = await requireAppConfigFile(root);

    if (!(await renameApp(configFile, name))) {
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
      throw createMissingInputError("--name", "the app's name");
    }

    if (this.flags.format === undefined) {
      throw createMissingInputError("--format", "the config file's format");
    }

    if (this.flags.domain === undefined) {
      throw createMissingInputError("--domain", "the app's features");
    }
  }

  /**
   * Takes each answer from its flag, else asks for it.
   *
   * @param domainOptions - The features the project's lib-app offers.
   *
   * @throws A {@link CommandError} If `--domain` names a feature lib-app doesn't offer.
   */
  private async ask(domainOptions: { label: string; value: string }[]) {
    const unknown = (this.flags.domain ?? []).filter(
      (domain) => !domainOptions.some(({ value }) => value === domain),
    );

    if (unknown.length > 0) {
      throw new CommandError({
        code: "invalid-usage",
        exitCode: EXIT_CODES.USAGE,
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
