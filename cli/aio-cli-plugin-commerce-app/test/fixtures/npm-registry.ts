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

import { createHash } from "node:crypto";
import { once } from "node:events";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";

import { parseOrThrow } from "@aio-commerce-sdk/runtime-utils/valibot";
import { unpackTar } from "modern-tar";
import * as v from "valibot";

import type { AddressInfo } from "node:net";

/** Where `pnpm turbo run build pack` puts each package's tarball, as `.github/DEVELOPMENT.md` documents. */
const LOCAL_TESTING_DIR = fileURLToPath(
  new URL("../../../../.local-testing/", import.meta.url),
);

const NPM_REGISTRY = "https://registry.npmjs.org";

/** The fields of a tarball's `package.json` that the registry reads. */
const ManifestSchema = v.looseObject({ name: v.string(), version: v.string() });

/** A package of the repository, packed as npm downloads it. */
export type PackedPackage = {
  file: string;
  manifest: v.InferOutput<typeof ManifestSchema>;
  tarball: Buffer;
};

/**
 * Reads the tarballs in `.local-testing/`, as `pnpm turbo run build pack` wrote them.
 *
 * @throws An {@link Error} If a tarball has no `package/package.json`.
 */
export async function packedPackages(): Promise<PackedPackage[]> {
  const files = await readdir(LOCAL_TESTING_DIR);

  return await Promise.all(
    files
      .filter((file) => file.endsWith(".tgz"))
      .map(async (file) => {
        const tarball = await readFile(join(LOCAL_TESTING_DIR, file));
        const entries = await unpackTar(gunzipSync(tarball));
        const manifest = entries.find(
          ({ header }) => header.name === "package/package.json",
        );

        if (!manifest?.data) {
          throw new Error(`${file} has no package/package.json.`);
        }

        return {
          file,
          manifest: parseOrThrow(
            ManifestSchema,
            JSON.parse(new TextDecoder().decode(manifest.data)),
          ),
          tarball,
        };
      }),
  );
}

/** The npm metadata document of the packed versions of the package `name`. */
function packument(name: string, versions: PackedPackage[], url: string) {
  return {
    "dist-tags": { latest: versions.at(-1)?.manifest.version },
    name,
    versions: Object.fromEntries(
      versions.map(({ file, manifest, tarball }) => [
        manifest.version,
        {
          ...manifest,
          dist: {
            integrity: `sha512-${createHash("sha512").update(tarball).digest("base64")}`,
            shasum: createHash("sha1").update(tarball).digest("hex"),
            tarball: `${url}/${manifest.name}/-/${file}`,
          },
        },
      ]),
    ),
  };
}

/** A local npm registry, and the environment that points npm at it. */
export type Registry = {
  close: () => Promise<void>;

  /** Variables for npm: the registry, and an empty user config, so the user's `.npmrc` doesn't apply. */
  env: Record<string, string>;
};

/**
 * Starts an npm registry on a local port that serves `packages` and redirects every other request
 * to registry.npmjs.org.
 */
export async function startRegistry(
  packages: PackedPackage[],
): Promise<Registry> {
  const server = createServer((request, response) => {
    const [name, file] = decodeURIComponent(request.url ?? "/")
      .slice(1)
      .split("/-/");
    const versions = packages.filter(({ manifest }) => manifest.name === name);
    const match = versions.find((version) => version.file === file);

    if (match) {
      response.writeHead(200, { "content-type": "application/octet-stream" });
      response.end(match.tarball);
    } else if (versions.length > 0 && file === undefined) {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(
        JSON.stringify(
          packument(name, versions, `http://${request.headers.host}`),
        ),
      );
    } else {
      response.writeHead(302, { location: `${NPM_REGISTRY}${request.url}` });
      response.end();
    }
  });

  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  const configDir = await mkdtemp(join(tmpdir(), "npmrc-"));
  const userConfig = join(configDir, ".npmrc");
  await writeFile(userConfig, "");

  return {
    close: async () => {
      server.closeAllConnections();
      server.close();
      await once(server, "close");
      await rm(configDir, { force: true, recursive: true });
    },
    env: {
      npm_config_audit: "false",
      npm_config_fund: "false",
      npm_config_registry: `${url}/`,
      npm_config_update_notifier: "false",
      npm_config_userconfig: userConfig,
    },
  };
}
