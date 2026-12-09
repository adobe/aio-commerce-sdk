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
import { mkdir, readdir } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";

import { CommandError, commerceFlags } from "@adobe/aio-cli-lib-commerce";
import {
  getPackageManager,
  SUPPORTED_MANAGERS,
} from "@adobe/aio-cli-lib-commerce/project";
import { multiselect, select, text } from "@clack/prompts";
import { Args, Flags } from "@oclif/core";

import {
  APP_CONFIG_FORMATS,
  CONFIG_NAME,
  createAppConfig,
  isValidAppName,
  renameApp,
} from "#commands/app/init/config";
import {
  NEW_LOCK_FILES,
  pickPackageManager,
} from "#commands/app/init/package-manager";
import {
  ensurePackageJson,
  finishInit,
  installLibrariesOrUndo,
} from "#commands/app/init/setup";
import {
  copyTemplate,
  loadTemplateCatalog,
  resolveTemplate,
  splitTemplateRef,
  TEMPLATE_GROUPS,
} from "#commands/app/init/templates";
import { BaseCommand } from "#lib/command";
import {
  findAppConfigFile,
  hasUsableLibApp,
  LIB_APP,
  loadLibApp,
  readAppConfig,
  requireAppConfigFile,
  SDK,
} from "#lib/project";
import shippedCatalog from "#templates.json" with { type: "json" };

import type { PackageManagerName } from "@adobe/aio-cli-lib-commerce/project";
import type { AppConfigFormat } from "#commands/app/init/config";
import type { Template, TemplateSource } from "#commands/app/init/templates";

/** The app's name when the prompt gets an empty answer. */
const DEFAULT_APP_NAME = "My Application";

/**
 * Whether `init` has to write an app config in the folder: it has no `package.json`, or its
 * lib-app finds no app config there. Without lib-app, only the install can tell, so it is `false`.
 *
 * @param root - The folder `init` sets up.
 */
async function needsAppConfig(root: string) {
  if (!existsSync(join(root, "package.json"))) {
    return true;
  }

  return hasUsableLibApp(root) && (await findAppConfigFile(root)) === null;
}

export default class Init extends BaseCommand<typeof Init> {
  public static override summary = "Set up an App Management app in a folder";

  public static override description = [
    `Sets up the app in PATH. Without PATH, a terminal asks which folder, the current one by default, and without a terminal it is the current folder. It shows the folder before it writes anything, creates it when it doesn't exist, and asks before it changes a folder that isn't empty or is inside another app project. It creates package.json when there is none, installs ${SDK} and ${LIB_APP}, and writes app.commerce.config from your answers when the folder has none.`,
    "With --template, it starts from an App Management starter kit, sample or reference app instead. It downloads the template into the folder, which must not be in an app project or hold any of the template's files, installs its dependencies and sets the app's name in its config.",
    "Then it sets the package's name, description and version from the config, adds the hook variables to .env and runs sync. It ends with the checks of aio commerce app doctor --local that don't pass yet and the next steps. Without a terminal, pass every answer as a flag, and --yes for a folder that isn't empty or is inside another app project.",
    `The templates this plugin ships with\n${shippedCatalog.templates.map(({ name }) => name).join("\n")}`,
  ].join("\n\n");

  public static override examples = [
    "<%= config.bin %> <%= command.id %>",
    "<%= config.bin %> <%= command.id %> my-app --name <NAME> --format ts --domain webhooks",
    "<%= config.bin %> <%= command.id %> --yes --name <NAME> --format ts --domain webhooks",
    "<%= config.bin %> <%= command.id %> --template payment-method --name <NAME>",
    "<%= config.bin %> <%= command.id %> --template payment-method --name <NAME> --package-manager pnpm",
    "<%= config.bin %> <%= command.id %> --ref <BRANCH>",
  ];

  public static override args = {
    path: Args.string({
      description: "The folder to set up. The current folder by default.",
    }),
  };

  public static override usage = [
    "<%= command.id %> [PATH] [--name <value>] [--format ts|esm|cjs] [--domain <value>...] [--package-manager npm|pnpm|yarn|bun] [-y]",
    "<%= command.id %> [PATH] --template <value> [--ref <branch|tag|commit>] [--name <value>] [--package-manager npm|pnpm|yarn|bun] [-y]",
  ];

  public static override flags = {
    ...commerceFlags.yes,
    domain: Flags.string({
      description:
        "A domain of the app config to start with, such as webhooks. Repeat it for more. Without it, a terminal asks.",
      multiple: true,
    }),
    format: Flags.option({
      description:
        "The format of the app config file: TypeScript, an ES module or a CommonJS module.",
      options: APP_CONFIG_FORMATS,
    })(),
    name: Flags.string({
      description:
        "The app's display name, of letters, numbers, spaces and hyphens. Its id is the name in kebab case.",
    }),
    "package-manager": Flags.option({
      aliases: ["pm"],
      description:
        "The package manager to install with: npm, pnpm, yarn (Yarn 1) or bun. Without it, init uses the folder's package manager, else npm. Alias: --pm.",
      options: SUPPORTED_MANAGERS,
    })(),
    ref: Flags.string({
      description:
        "The branch, tag or commit of the template's repository to start from, for the template --template names or the one you pick.",
      exclusive: ["domain", "format"],
      helpValue: "<branch|tag|commit>",
    }),
    template: Flags.string({
      description:
        "The starter kit, sample or reference app to start from, by a name the description lists or as github:<owner>/<repo>/<path>. Add #<ref> for a branch, tag or commit. Without it, a terminal offers the list.",
      exclusive: ["domain", "format"],
    }),
  };

  protected override readonly project = "none";

  public async run() {
    const { name, ref } = this.flags;
    const { path } = this.args;
    const templateRef =
      this.flags.template === undefined
        ? undefined
        : splitTemplateRef(this.flags.template).ref;

    if (ref !== undefined && templateRef !== undefined && ref !== templateRef) {
      throw new CommandError({
        code: "invalid-input",
        details: { invalid: [{ input: "ref", value: ref }], missing: [] },
        exit: "usage",
        hint: "Give the ref in one place only.",
        message: `--ref ${ref} conflicts with the #${templateRef} in --template.`,
      });
    }

    // Without a terminal no prompt changes the folder, so this is the folder init sets up.
    this.input.require(
      await this.requiredAnswers(resolve(path ?? ".")),
      name === undefined || isValidAppName(name)
        ? []
        : [{ input: "name", value: name }],
    );

    const root = resolve(
      path ?? (this.input.interactive ? await this.askFolder() : "."),
    );

    this.output.context([["Folder", root]]);
    const effects: string[] = [];
    // --template refuses a folder inside an app project later, before it writes anything.
    const nearestConfig =
      this.flags.template === undefined ? await findAppConfigFile(root) : null;
    const projectRoot = nearestConfig === null ? root : dirname(nearestConfig);

    if (projectRoot !== root) {
      this.output.log.warn(
        `${root} is inside the app project at ${projectRoot}, so init would set up a second app project in it.`,
      );
      effects.push(`The folder becomes an app project inside ${projectRoot}.`);
    }

    const entries = existsSync(root) ? await readdir(root) : [];

    if (entries.length > 0) {
      effects.push("The folder isn't empty, and init may change files in it.");
    }

    if (effects.length > 0) {
      await this.confirm({
        action: "set up the app in",
        effects,
        target: root,
      });
    }

    await mkdir(root, { recursive: true });
    process.chdir(root);

    const packageManager = await pickPackageManager(
      root,
      this.flags["package-manager"],
      this.output,
      this.diagnostics,
    );
    const template = await this.chooseTemplate();

    if (template) {
      await this.initFromTemplate(template, packageManager);
      return;
    }

    // Without lib-app, whether the folder needs an app config shows only after the install.
    let answers = (await needsAppConfig(root))
      ? await this.askNameAndFormat()
      : undefined;

    const { log } = this.output;
    const createdPackageJson = await ensurePackageJson(root, log);

    await installLibrariesOrUndo(
      root,
      createdPackageJson,
      this.output,
      this.diagnostics,
      packageManager,
    );

    const configFile = await findAppConfigFile(root);

    if (configFile === null) {
      const { config: libAppConfig } = await loadLibApp(root);
      const options = Object.entries(
        libAppConfig.COMMERCE_APP_CONFIG_DOMAIN_DEFAULTS,
      ).map(([value, { label }]) => ({ label, value }));
      const allowed = options.map(({ value }) => value);

      this.input.require(
        { domain: this.flags.domain, format: this.flags.format, name },
        (this.flags.domain ?? [])
          .filter((domain) => !allowed.includes(domain))
          .map((value) => ({ allowed, input: "domain", value })),
      );

      answers ??= await this.askNameAndFormat();
      await createAppConfig(
        root,
        libAppConfig,
        { ...answers, domains: await this.askDomains(options) },
        log,
      );
    }

    const config = await readAppConfig(root);

    if (configFile !== null) {
      log.info.tight(`Using the app's ${CONFIG_NAME} file.`);
    }

    await finishInit(root, config.metadata, this.output, this.diagnostics);
  }

  /**
   * The flags that answer the questions `init` would ask in the folder, which a run without a
   * terminal needs.
   *
   * @param root - The folder `init` sets up.
   */
  private async requiredAnswers(root: string) {
    const { domain, format, name, ref, template } = this.flags;

    if (template !== undefined || ref !== undefined) {
      return { name, template };
    }

    return (await needsAppConfig(root)) ? { domain, format, name } : {};
  }

  /**
   * Picks the template: the one `--template` names, else on a terminal outside an app project the
   * one the user picks, at the ref `--ref` names. With `--ref`, the terminal offers only templates,
   * also inside an app project, which the template then refuses.
   *
   * @returns The template, or `undefined` to start from scratch.
   */
  private async chooseTemplate(): Promise<TemplateSource | undefined> {
    const { domain, format, ref, template } = this.flags;

    if (template !== undefined) {
      const resolved = await resolveTemplate(template, this.diagnostics);
      return { ...resolved, ref: resolved.ref ?? ref };
    }

    if (
      domain !== undefined ||
      format ||
      (ref === undefined &&
        (await findAppConfigFile(process.cwd())) !== null) ||
      !this.input.interactive
    ) {
      return;
    }

    const start = await this.input.ask("template", (io) =>
      select({
        ...io,
        message: "How do you want to start?",
        options: [
          ...(ref === undefined
            ? [
                {
                  hint: "Pick the config file's format and domains",
                  label: "From scratch",
                  value: "scratch" as const,
                },
              ]
            : []),
          ...TEMPLATE_GROUPS,
        ],
      }),
    );

    if (start === "scratch") {
      return;
    }

    const catalog = await loadTemplateCatalog(this.diagnostics);
    const picked = await this.input.ask("template", (io) =>
      select<Template>({
        ...io,
        message: "Which one do you want to start from?",
        options: catalog
          .filter(({ group }) => group === start)
          .map((entry) => ({
            hint: entry.description,
            label: entry.name,
            value: entry,
          })),
      }),
    );

    return { ...picked, ref };
  }

  /**
   * Downloads the template into the working directory, installs its dependencies, names the app and
   * finishes the init.
   *
   * @param template - The template to start from.
   * @param chosenPackageManager - The package manager to install with, else the template's.
   *
   * @throws A {@link CommandError} If the folder is in an app project, the template can't be
   * copied, or its dependencies can't be installed.
   */
  private async initFromTemplate(
    template: TemplateSource,
    chosenPackageManager: PackageManagerName | undefined,
  ) {
    const root = process.cwd();
    const existingConfig = await findAppConfigFile(root);

    if (existingConfig !== null) {
      throw new CommandError({
        code: "project-exists",
        hint: "Run `aio commerce app init` without --template to finish setting up that project, or run the command in a folder outside it.",
        message: `${dirname(existingConfig)} is already an app project, with an ${CONFIG_NAME} file.`,
      });
    }

    const name = await this.askName();
    const { log } = this.output;

    const { count, replacedLocks, url } = await this.output.spinner(
      `Copying the ${template.name} template`,
      async () => await copyTemplate(template, root, chosenPackageManager),
    );
    log.success(
      `Copied ${count} ${count === 1 ? "file" : "files"} from ${url}.`,
    );

    const packageManager = await getPackageManager(root, {
      diagnostics: this.diagnostics,
      packageManager: chosenPackageManager,
    });
    await this.output.spinner(
      `Installing the template's dependencies with ${packageManager.name}`,
      async () => await packageManager.install({ quiet: this.output.quiet }),
    );
    log.success.tight(
      `Installed the template's dependencies with ${packageManager.name}.`,
    );

    if (replacedLocks.length > 0) {
      log.success.tight(
        `Replaced the template's ${replacedLocks.join(" and ")} with ${NEW_LOCK_FILES[packageManager.name]}.`,
      );
    }

    const configFile = await requireAppConfigFile(root);

    if (!(await renameApp(configFile, name))) {
      log.warn.tight(
        `Could not set the app's name in ${CONFIG_NAME}. Set metadata.displayName and metadata.id in it yourself.`,
      );
    }

    const config = await readAppConfig(root);
    await finishInit(root, config.metadata, this.output, this.diagnostics);
  }

  /** The folder to set up the app in, from a prompt that offers the current one. */
  private async askFolder() {
    return await this.input.ask("path", (io) =>
      text({
        ...io,
        defaultValue: ".",
        message: "Which folder do you want to set up the app in?",
        placeholder: ".",
      }),
    );
  }

  /** The app's name and the format of its config file, from their flags, else from prompts. */
  private async askNameAndFormat() {
    const format =
      this.flags.format ??
      (await this.input.ask("format", (io) =>
        select<AppConfigFormat>({
          ...io,
          message: "What format do you want to use for the config file?",
          options: [
            { hint: "Recommended", label: "TypeScript", value: "ts" },
            { label: "JavaScript as an ES module", value: "esm" },
            { label: "JavaScript as a CommonJS module", value: "cjs" },
          ],
        }),
      ));

    return { format, name: await this.askName() };
  }

  /**
   * The domains to start the app config with, from `--domain`, else from a prompt.
   *
   * @param options - The domains the project's lib-app offers.
   */
  private async askDomains(options: { label: string; value: string }[]) {
    return (
      this.flags.domain ??
      (await this.input.ask("domain", (io) =>
        multiselect({
          ...io,
          message:
            "What domains do you want to add to your app? Press Space to select or deselect one, and Enter to submit.",
          options,
          required: true,
        }),
      ))
    );
  }

  /** The app's name from `--name`, else from a prompt. */
  private async askName() {
    const name =
      this.flags.name ??
      (await this.input.ask("name", (io) =>
        text({
          ...io,
          defaultValue: DEFAULT_APP_NAME,
          message: "What is the name of your app?",
          placeholder: DEFAULT_APP_NAME,
          // An empty answer takes the default only after the validation.
          validate: (value) =>
            isValidAppName(value || DEFAULT_APP_NAME)
              ? undefined
              : "Use letters, numbers, spaces and hyphens.",
        }),
      ));

    return name.trim();
  }
}
