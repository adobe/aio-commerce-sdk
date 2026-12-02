import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { parentPort, workerData } from "node:worker_threads";

// The local npm registry of the tests. It runs in a worker thread because the plugin runs the
// package manager with `spawnSync`, which blocks the test's own thread until npm exits.
const NPM_REGISTRY = "https://registry.npmjs.org";

const { packages } = workerData;

let url = "";

function tarballName({ name, version }) {
  return `${name.split("/").at(-1)}-${version}.tgz`;
}

function packument(versions) {
  return {
    "dist-tags": { latest: versions.at(-1).manifest.version },
    name: versions[0].manifest.name,
    versions: Object.fromEntries(
      versions.map(({ manifest, tarball }) => [
        manifest.version,
        {
          ...manifest,
          dist: {
            integrity: `sha512-${createHash("sha512").update(tarball).digest("base64")}`,
            shasum: createHash("sha1").update(tarball).digest("hex"),
            tarball: `${url}/${manifest.name}/-/${tarballName(manifest)}`,
          },
        },
      ]),
    ),
  };
}

const server = createServer((request, response) => {
  const [name, tarball] = decodeURIComponent(request.url ?? "/")
    .slice(1)
    .split("/-/");
  const versions = packages.filter(({ manifest }) => manifest.name === name);
  const match = versions.find(
    ({ manifest }) => tarballName(manifest) === tarball,
  );

  if (match) {
    response.writeHead(200, { "content-type": "application/octet-stream" });
    response.end(match.tarball);
  } else if (versions.length > 0 && tarball === undefined) {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify(packument(versions)));
  } else {
    response.writeHead(302, { location: `${NPM_REGISTRY}${request.url}` });
    response.end();
  }
});

parentPort.on("message", () => {
  server.closeAllConnections();
  server.close(() => parentPort.close());
});

server.listen(0, "127.0.0.1", () => {
  url = `http://127.0.0.1:${server.address().port}`;
  parentPort.postMessage(url);
});
