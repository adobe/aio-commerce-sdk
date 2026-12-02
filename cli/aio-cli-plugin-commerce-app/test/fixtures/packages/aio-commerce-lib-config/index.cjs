"use strict";
const { randomBytes } = require("node:crypto");

const KEY = /^[0-9a-f]{64}$/iu;

exports.generateEncryptionKey = () => randomBytes(32).toString("hex");
exports.validateEncryptionKey = (key) => {
  if (!KEY.test(key)) {
    throw new Error("The key must be 64 hex characters.");
  }
};
