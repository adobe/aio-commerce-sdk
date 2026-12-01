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

import { Logger } from "tslog";

import type { ILogObj } from "tslog";

const SECRET_KEYS = [
  "accessToken",
  "apiKey",
  "authorization",
  "clientSecret",
  "clientSecrets",
  "password",
  "token",
  "AIO_COMMERCE_CONFIG_ENCRYPTION_KEY",
];

/** Creates the diagnostics logger. It writes to stderr, and only when `enabled`. */
export function createLogger(enabled: boolean) {
  const logger = new Logger<ILogObj>({
    mask: { caseInsensitive: true, keys: SECRET_KEYS },
    type: "hidden",
  });

  if (enabled) {
    logger.attachTransport({
      format: "pretty",
      write: (_record, line) => {
        process.stderr.write(`${line}\n`);
      },
    });
  }

  return logger;
}
