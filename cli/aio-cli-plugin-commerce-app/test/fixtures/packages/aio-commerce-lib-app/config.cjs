"use strict";
const { existsSync, readFileSync } = require("node:fs");
const { join } = require("node:path");

const NAMES = [
  "app.commerce.config.js",
  "app.commerce.config.cjs",
  "app.commerce.config.mjs",
  "app.commerce.config.ts",
  "app.commerce.config.mts",
  "app.commerce.config.cts",
];

const DOMAIN_DEFAULTS = {
  "eventing.commerce": {
    label: "Commerce Events",
    value: [{ events: [], provider: { label: "Provider" } }],
  },
  webhooks: {
    label: "Webhooks",
    value: [
      {
        description: "A webhook.",
        label: "Webhook",
        webhook: {
          batch_name: "my_app",
          hook_name: "my_hook",
          method: "POST",
          url: "https://example.com/webhook",
          webhook_method: "plugin.method",
          webhook_type: "after",
        },
      },
    ],
  },
};

function options() {
  return JSON.parse(readFileSync(join(__dirname, "options.json"), "utf8"));
}

function validationError(message) {
  const error = new Error(message);
  error.name = "CommerceSdkValidationError";
  error.display = () =>
    "Invalid commerce app config\n└── metadata.id: Invalid id";
  return error;
}

exports.COMMERCE_APP_CONFIG_DOMAIN_DEFAULTS = DOMAIN_DEFAULTS;
exports.COMMERCE_APP_CONFIG_DOMAINS = [
  "metadata",
  ...Object.keys(DOMAIN_DEFAULTS),
];
exports.resolveCommerceAppConfig = (cwd) => {
  const name = NAMES.find((candidate) => existsSync(join(cwd, candidate)));
  return Promise.resolve(name ? join(cwd, name) : null);
};
exports.hasNamedCommerceAppConfigExports = () =>
  Promise.resolve(options().hasNamedExports);
exports.validateCommerceAppConfig = (config) => {
  const { invalidConfig } = options();
  if (invalidConfig) {
    throw validationError(invalidConfig);
  }

  return config;
};
exports.parseCommerceAppConfig = () =>
  Promise.resolve().then(() =>
    exports.validateCommerceAppConfig(options().config),
  );
