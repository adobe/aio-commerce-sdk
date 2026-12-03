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

/** Where the app config comes from. */
export type ConfigSource = {
  /** Path of the `app.commerce.config.*` file, relative to the project root. */
  path: string;

  /** Whether the config module has named exports besides its default export. */
  hasNamedExports: boolean;
};

/** What a project needs to work with this version of lib-app, as a function of its app config. */
export type ProjectDescription = {
  /** The files lib-app writes, scaffolds or removes. */
  files: ProjectFiles;

  /**
   * The Commerce extension points the project needs, in the order `app.config.yaml` must list
   * them.
   */
  extensions: ExtensionNeeds[];

  /** What the project's `package.json` needs. */
  package: PackageNeeds;

  /**
   * Runtime actions the config references and the user writes. They must exist, but a sync can't
   * create them.
   */
  actionReferences: ActionReference[];

  /**
   * Commands containing one of these strings are removed from every hook of every extension point
   * in `app.config.yaml`, including those the project no longer needs.
   */
  obsoleteHookCommands: string[];

  /**
   * Whether the project's actions are TypeScript, so App Builder's webpack build must compile `.ts`
   * files.
   */
  typeScriptActions: boolean;

  /** Work that follows writing the files. */
  after: AfterSync;
};

/** Files lib-app writes or removes. Paths are relative to the project root. */
export type ProjectFiles = {
  /** Files lib-app owns, with their full content. They are overwritten on every sync. */
  generated: Record<string, string>;

  /** Files created only when they don't exist yet. */
  scaffolds: Scaffold[];

  /** Files that must no longer exist. */
  obsolete: string[];
};

/** A group of files created together. */
export type Scaffold = {
  /** The files and their content. Each one is created only when it doesn't exist. */
  files: Record<string, string>;

  /** The group is skipped when any of these paths exists. */
  unlessExists?: string[];

  /** What the package needs when any file of the group is created. */
  package?: PackageNeeds;
};

/** What an extension point needs in `app.config.yaml`, `install.yaml` and its `ext.config.yaml`. */
export type ExtensionNeeds = {
  /** The extension point id, such as `commerce/extensibility/1`. */
  extensionPointId: string;

  /** Path of the extension point's `ext.config.yaml`, relative to the project root. */
  extConfigPath: string;

  /** Commands each hook must run. They join any other commands of the hook with `&&`. */
  hooks: Record<string, string>;

  /** The `web` folder. An existing value wins. */
  web?: string;

  /** The exact list of `workerProcess` action implementations. */
  workerProcess: string[];

  /** The `view` web implementations, used only when the extension point has none. */
  view: string[];

  /** Runtime packages lib-app owns. A sync replaces each package's `actions` map. */
  packages: Record<string, RuntimePackageNeeds>;

  /**
   * Action inputs to remove from the `ext.config.yaml`. With a `value`, only an input with that
   * value is removed.
   */
  obsoleteInputs: ObsoleteInput[];
};

/** A runtime package in an `ext.config.yaml`. */
export type RuntimePackageNeeds = {
  /** The package's license, as an SPDX id. */
  license: string;

  /** Inputs the package must have. Other inputs stay. */
  inputs: Record<string, string>;

  /** The package's actions, by name. They replace the package's `actions` map. */
  actions: Record<string, ActionNeeds>;
};

/** A runtime action lib-app owns. */
export type ActionNeeds = {
  /** The action's file, relative to the `ext.config.yaml`. */
  function: string;

  /** The action is always a web action. */
  web: "yes";

  /** The action's annotations, such as `require-adobe-auth`. */
  annotations: Record<string, boolean>;

  /** Inputs the action must have. Other inputs the user added stay. */
  inputs: Record<string, string>;

  /** The action's limits. The timeout is in milliseconds. */
  limits?: { timeout: number };

  /** Values used only when the action has none. */
  defaults: { runtime: string };
};

/** An action input that must no longer exist. */
export type ObsoleteInput = {
  /** The action, as `<package>/<action>`. */
  action: string;

  /** The input's name. */
  input: string;

  /** Remove the input only when it has this value. */
  value?: string;
};

/** What the project's `package.json` needs. */
export type PackageNeeds = {
  /** Entries `imports` must have. */
  imports?: Record<string, string>;

  /**
   * Scripts the project needs. A script that is `partOf` another runs from it as
   * `<package manager> run <name>`.
   */
  scripts?: PackageScript[];

  /**
   * Packages that must be declared and installed at a matching version, unless the project already
   * declares them.
   */
  dependencies?: Record<string, string>;

  /** As `dependencies`, for `devDependencies`. */
  devDependencies?: Record<string, string>;

  /** Values `package.json` must have at a key path. */
  fields?: { path: string[]; value: unknown }[];
};

/** A `package.json` script. */
export type PackageScript = {
  /** The script's name under `scripts`. */
  name: string;

  /** The command the script runs. */
  command: string;

  /** The script this one runs from, as `<package manager> run <name>`. */
  partOf?: "typecheck";
};

/** A runtime action the config references. */
export type ActionReference = {
  /** The action, as `<package>/<action>`. */
  action: string;

  /** The extension point whose `ext.config.yaml` must declare it. */
  extensionPointId: string;

  /** Where the config references it, such as `webhooks.0.runtimeAction`. */
  configPath: string;

  /** Whether the action must be a web action. */
  web: boolean;
};

/** Work that follows writing the files. */
export type AfterSync = {
  /**
   * Bundle the TypeScript app config into the module the generated actions import. Paths are
   * relative to the project root. The runtime needs an ESM bundle for the `node` platform with
   * `node22` as the target, and every package kept external.
   */
  bundleAppConfig?: { entry: string; outfile: string };

  /** Validate `AIO_COMMERCE_CONFIG_ENCRYPTION_KEY`, or create it when it is missing. */
  encryptionKey: boolean;
};
