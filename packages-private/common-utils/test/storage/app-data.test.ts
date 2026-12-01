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

import { describe, expect, test, vi } from "vitest";

import {
  AppDataPathError,
  AppDataValueError,
  deleteAppData,
  listAppData,
  MASKED_VALUE,
  maskEncryptedValues,
  normalizeAppDataFile,
  normalizeAppDataFolder,
  readAppData,
  restoreMaskedValues,
  writeAppData,
} from "#storage/app-data";

import type { Files, RemoteFileProperties } from "@adobe/aio-lib-files";

const LAST_MODIFIED = new Date("2026-01-02T03:04:05.000Z");

const mocks = vi.hoisted(() => ({ init: vi.fn() }));
vi.mock("@adobe/aio-lib-files", () => ({ init: mocks.init }));

/** Builds a file entry as returned by aio-lib-files. */
function remoteFile(name: string, contentLength = 10): RemoteFileProperties {
  return {
    contentLength,
    contentType: "application/json",
    creationTime: LAST_MODIFIED.toISOString(),
    etag: "etag",
    internalUrl: "",
    isDirectory: false,
    isPublic: name.startsWith("public/"),
    lastModified: LAST_MODIFIED as unknown as string,
    name,
    url: "",
  };
}

/** Builds an in-memory aio-lib-files client that mimics its listing behavior. */
function memoryFiles(contents: Record<string, string>) {
  const names = Object.keys(contents);
  const list = vi.fn((path = "/") => {
    if (path === "/" || path.endsWith("/")) {
      const prefix = path === "/" ? "" : path;
      return Promise.resolve(
        names
          .filter((name) => name.startsWith(prefix))
          .slice(0, 1000)
          .map((name) => remoteFile(name, Buffer.byteLength(contents[name]))),
      );
    }

    return Promise.resolve(
      path in contents
        ? [remoteFile(path, Buffer.byteLength(contents[path]))]
        : [],
    );
  });

  const read = vi.fn(
    (path: string, options?: { position?: number; length?: number }) => {
      const buffer = Buffer.from(contents[path] ?? "");
      return Promise.resolve(
        options?.length === undefined
          ? buffer
          : buffer.subarray(0, options.length),
      );
    },
  );

  const write = vi.fn((path: string, content: string) => {
    contents[path] = content;
    return Promise.resolve(Buffer.byteLength(content));
  });

  const remove = vi.fn((path: string) => {
    const deleted = Object.keys(contents).filter((name) =>
      path.endsWith("/") ? name.startsWith(path) : name === path,
    );
    for (const name of deleted) {
      delete contents[name];
    }
    return Promise.resolve(deleted);
  });

  return { delete: remove, list, read, write } as unknown as Files & {
    delete: typeof remove;
    list: typeof list;
    read: typeof read;
    write: typeof write;
  };
}

describe("normalizeAppDataFolder", () => {
  test.each([
    ["", ""],
    ["/", ""],
    ["scope", "scope/"],
    ["scope/", "scope/"],
    ["a/b", "a/b/"],
  ])("normalizes %j to %j", (input, expected) => {
    expect(normalizeAppDataFolder(input)).toBe(expected);
  });

  test.each([
    "/scope",
    "../secret",
    "a/../b",
    "a/./b",
    "a//b",
    "a\\b",
    "a\u0000b",
    "public",
    "public/images",
    "a".repeat(1025),
  ])("rejects %j", (input) => {
    expect(() => normalizeAppDataFolder(input)).toThrow(AppDataPathError);
  });
});

describe("normalizeAppDataFile", () => {
  test("accepts a relative file path", () => {
    expect(normalizeAppDataFile("scope/tree.json")).toBe("scope/tree.json");
  });

  test.each(["", "/a.json", "a/", "../a.json", "public/a.json"])(
    "rejects %j",
    (input) => {
      expect(() => normalizeAppDataFile(input)).toThrow(AppDataPathError);
    },
  );
});

describe("maskEncryptedValues", () => {
  test("masks nested encrypted strings and keeps the rest", () => {
    const value = {
      list: ["enc:abc", "plain", 1, null],
      nested: { password: "enc:xyz", user: "admin" },
      token: "enc:",
    };

    expect(maskEncryptedValues(value)).toEqual({
      list: [MASKED_VALUE, "plain", 1, null],
      nested: { password: MASKED_VALUE, user: "admin" },
      token: MASKED_VALUE,
    });
  });
});

describe("listAppData", () => {
  const contents = {
    "public/index.html": "<html></html>",
    "root.json": "{}",
    "scope/a/value.json": "{}",
    "scope/tree.json": "{}",
  };

  test("returns the direct children of the root without public files", async () => {
    const files = memoryFiles(contents);
    const listing = await listAppData("", { files });

    expect(files.list).toHaveBeenCalledWith("/");
    expect(listing).toEqual({
      entries: [
        { name: "scope", path: "scope/", type: "folder" },
        {
          lastModified: LAST_MODIFIED.toISOString(),
          name: "root.json",
          path: "root.json",
          size: 2,
          type: "file",
        },
      ],
      path: "",
      truncated: false,
    });
  });

  test("returns the direct children of a folder", async () => {
    const files = memoryFiles(contents);
    const listing = await listAppData("scope", { files });

    expect(files.list).toHaveBeenCalledWith("scope/");
    expect(listing.entries.map((entry) => entry.path)).toEqual([
      "scope/a/",
      "scope/tree.json",
    ]);
  });

  test("returns an empty listing for a missing folder", async () => {
    const listing = await listAppData("missing/", {
      files: memoryFiles(contents),
    });

    expect(listing).toEqual({
      entries: [],
      path: "missing/",
      truncated: false,
    });
  });

  test("marks a full page as truncated and probes the known root folders", async () => {
    const many = Object.fromEntries(
      Array.from({ length: 1000 }, (_, i) => [`a${i}.json`, "{}"]),
    );
    const files = memoryFiles({ ...many, "scope/tree.json": "{}" });

    const listing = await listAppData("", { files });

    expect(listing.truncated).toBe(true);
    expect(listing.entries[0]).toEqual({
      name: "scope",
      path: "scope/",
      type: "folder",
    });
    expect(files.list).toHaveBeenCalledWith("audit/");
  });

  test("uses the default aio-lib-files client", async () => {
    const files = memoryFiles(contents);
    mocks.init.mockResolvedValueOnce(files);

    await listAppData();
    expect(mocks.init).toHaveBeenCalled();
  });

  test("rejects an invalid path", async () => {
    await expect(
      listAppData("../", { files: memoryFiles({}) }),
    ).rejects.toThrow(AppDataPathError);
  });
});

describe("readAppData", () => {
  test("parses JSON and masks encrypted values", async () => {
    const files = memoryFiles({
      "config.json": JSON.stringify({ key: "enc:secret", name: "shop" }),
    });

    const value = await readAppData("config.json", { files });

    expect(value).toEqual({
      format: "json",
      lastModified: LAST_MODIFIED.toISOString(),
      path: "config.json",
      size: 34,
      truncated: false,
      value: { key: MASKED_VALUE, name: "shop" },
    });
  });

  test("returns text when the content is not JSON", async () => {
    const files = memoryFiles({ "note.txt": "hello" });

    const value = await readAppData("note.txt", { files });

    expect(value).toMatchObject({ format: "text", value: "hello" });
  });

  test("masks a text file that is an encrypted value", async () => {
    const files = memoryFiles({ "secret.txt": "enc:abc" });

    const value = await readAppData("secret.txt", { files });

    expect(value).toMatchObject({ format: "text", value: MASKED_VALUE });
  });

  test("truncates large files and masks encrypted values in the text", async () => {
    const files = memoryFiles({
      "big.json": JSON.stringify({ a: "enc:one", b: "enc:two-long-value" }),
    });

    const value = await readAppData("big.json", { files, maxBytes: 28 });

    expect(files.read).toHaveBeenCalledWith("big.json", { length: 28 });
    expect(value).toMatchObject({
      format: "text",
      truncated: true,
      value: `{"a":"${MASKED_VALUE}","b":"${MASKED_VALUE}`,
    });
  });

  test("returns null when the file does not exist", async () => {
    const value = await readAppData("missing.json", {
      files: memoryFiles({}),
    });

    expect(value).toBeNull();
  });

  test("uses the default aio-lib-files client", async () => {
    mocks.init.mockResolvedValueOnce(memoryFiles({ "a.json": "1" }));

    const value = await readAppData("a.json");
    expect(value).toMatchObject({ value: 1 });
  });

  test("rejects an invalid path", async () => {
    await expect(
      readAppData("../a.json", { files: memoryFiles({}) }),
    ).rejects.toThrow(AppDataPathError);
  });
});

describe("restoreMaskedValues", () => {
  test("restores masked values from the original", () => {
    expect(
      restoreMaskedValues(
        { list: [MASKED_VALUE, "b"], nested: { secret: MASKED_VALUE }, x: 2 },
        { list: ["enc:1", "a"], nested: { secret: "enc:2" }, x: 1 },
      ),
    ).toEqual({ list: ["enc:1", "b"], nested: { secret: "enc:2" }, x: 2 });
  });

  test("rejects masked values where there was no encrypted value", () => {
    expect(() =>
      restoreMaskedValues({ secret: MASKED_VALUE }, { secret: "plain" }),
    ).toThrow(AppDataValueError);
    expect(() => restoreMaskedValues({ added: MASKED_VALUE }, {})).toThrow(
      AppDataValueError,
    );
  });
});

describe("writeAppData", () => {
  test("writes JSON and keeps the encrypted values", async () => {
    const files = memoryFiles({
      "config/app.json": JSON.stringify({ name: "a", secret: "enc:abc" }),
    });

    const result = await writeAppData(
      "config/app.json",
      { format: "json", value: { name: "b", secret: MASKED_VALUE } },
      { files },
    );

    expect(files.write).toHaveBeenCalledWith(
      "config/app.json",
      JSON.stringify({ name: "b", secret: "enc:abc" }),
    );
    expect(result?.value).toEqual({ name: "b", secret: MASKED_VALUE });
  });

  test("writes text files as is", async () => {
    const files = memoryFiles({ "notes.txt": "old" });

    const result = await writeAppData(
      "notes.txt",
      { format: "text", value: "new" },
      { files },
    );

    expect(files.write).toHaveBeenCalledWith("notes.txt", "new");
    expect(result?.value).toBe("new");
  });

  test("rejects text edits of files with encrypted values", async () => {
    const files = memoryFiles({ "secret.txt": "enc:abc" });

    await expect(
      writeAppData("secret.txt", { format: "text", value: "x" }, { files }),
    ).rejects.toBeInstanceOf(AppDataValueError);
    expect(files.write).not.toHaveBeenCalled();
  });

  test("returns null when the file does not exist", async () => {
    const files = memoryFiles({});

    await expect(
      writeAppData("missing.json", { format: "json", value: {} }, { files }),
    ).resolves.toBeNull();
    expect(files.write).not.toHaveBeenCalled();
  });

  test("uses the default client when none is given", async () => {
    const files = memoryFiles({ "a.json": "{}" });
    mocks.init.mockResolvedValue(files);

    await writeAppData("a.json", { format: "json", value: { a: 1 } });

    expect(files.write).toHaveBeenCalledWith("a.json", '{"a":1}');
  });
});

describe("deleteAppData", () => {
  test("deletes a file", async () => {
    const files = memoryFiles({ "a.json": "{}", "b.json": "{}" });

    await expect(deleteAppData("a.json", { files })).resolves.toEqual({
      deleted: 1,
      path: "a.json",
    });
    expect(files.delete).toHaveBeenCalledWith("a.json");
  });

  test("deletes a folder", async () => {
    const files = memoryFiles({
      "config/a.json": "{}",
      "config/b.json": "{}",
      "other.json": "{}",
    });

    await expect(deleteAppData("config/", { files })).resolves.toEqual({
      deleted: 2,
      path: "config/",
    });
  });

  test("returns null when nothing is deleted", async () => {
    const files = memoryFiles({});

    await expect(deleteAppData("a.json", { files })).resolves.toBeNull();
  });

  test("refuses to delete the root folder", async () => {
    const files = memoryFiles({ "a.json": "{}" });

    await expect(deleteAppData("/", { files })).rejects.toBeInstanceOf(
      AppDataPathError,
    );
    expect(files.delete).not.toHaveBeenCalled();
  });
});
