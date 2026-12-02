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

import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

import { packTar } from "modern-tar";
import { HttpResponse, http } from "msw";

const TEMPLATES_DIR = fileURLToPath(new URL("templates/", import.meta.url));

/** The URL the plugin reads the template catalog from. */
export const CATALOG_URL =
  "https://raw.githubusercontent.com/adobe/aio-commerce-sdk/HEAD/cli/aio-cli-plugin-commerce-app/templates.json";

/** The name of the file that the unsafe entries of the archive point to, outside the template's folder. */
export const ESCAPED_FILE = "aio-commerce-template-escaped.txt";

/** Entries a tarball can hold that must not be written: a path out of the folder, an absolute path and a symlink. */
function entriesOutside(prefix: string) {
  return [
    {
      body: "escaped",
      header: {
        name: `${prefix}/apps/payment-method/../../../${ESCAPED_FILE}`,
        size: 7,
      },
    },
    {
      body: "escaped",
      header: {
        name: `${prefix}/apps/payment-method//tmp/${ESCAPED_FILE}`,
        size: 7,
      },
    },
    {
      header: {
        linkname: `../../../${ESCAPED_FILE}`,
        name: `${prefix}/apps/payment-method/link.txt`,
        size: 0,
        type: "symlink" as const,
      },
    },
  ];
}

/** Serves the test catalog, `templates/catalog.json`, as the catalog on GitHub. */
export async function serveCatalog() {
  const catalog = JSON.parse(
    await readFile(join(TEMPLATES_DIR, "catalog.json"), "utf8"),
  );
  return http.get(CATALOG_URL, () => HttpResponse.json(catalog));
}

/**
 * Serves the archive of `repository` at `ref`, as GitHub builds it: every file of
 * `templates/repository` under a folder named after the repository and the ref.
 *
 * @param options.unsafeEntries - Whether the archive also holds entries that point outside the
 * template's folder.
 */
export async function serveRepository(
  repository: string,
  { ref = "HEAD", unsafeEntries = false } = {},
) {
  const root = join(TEMPLATES_DIR, "repository");
  const paths = await readdir(root, { recursive: true, withFileTypes: true });
  const prefix = `${repository.split("/")[1]}-${ref.replaceAll("/", "-")}`;

  const entries = await Promise.all(
    paths
      .filter((entry) => entry.isFile())
      .map(async (entry) => {
        const path = join(entry.parentPath, entry.name);
        const body = await readFile(path);
        return {
          body,
          header: {
            name: `${prefix}/${path.slice(root.length + 1)}`,
            size: body.length,
          },
        };
      }),
  );

  const archive = gzipSync(
    await packTar(
      unsafeEntries ? [...entries, ...entriesOutside(prefix)] : entries,
    ),
  );
  return http.get(
    `https://codeload.github.com/${repository}/tar.gz/${ref}`,
    () => new HttpResponse(archive),
  );
}
