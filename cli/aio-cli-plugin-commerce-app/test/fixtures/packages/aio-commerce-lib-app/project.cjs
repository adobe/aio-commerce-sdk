"use strict";
const { readFileSync } = require("node:fs");
const { join } = require("node:path");

exports.describeProject = () =>
  JSON.parse(readFileSync(join(__dirname, "options.json"), "utf8")).description;
