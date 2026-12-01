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

import { init as initFiles } from "@adobe/aio-lib-files";

import type { Files, RemoteFileProperties } from "@adobe/aio-lib-files";

/** The placeholder that replaces encrypted values. */
export const MASKED_VALUE = "*****";

/** The prefix of values encrypted by the SDK. */
const ENCRYPTED_PREFIX = "enc:";

/** The default maximum number of bytes returned when reading a file. */
export const DEFAULT_APP_DATA_MAX_BYTES = 1024 * 1024;

/** The maximum length accepted for a path. */
const MAX_PATH_LENGTH = 1024;

/** The number of entries aio-lib-files returns in its first (and only) page. */
const LIST_PAGE_SIZE = 1000;

/** The folder aio-lib-files uses for public files, which are not app data. */
const PUBLIC_FOLDER = "public";

/**
 * Top level folders written by the SDK. They are probed when the root listing is truncated,
 * so they stay visible even when one of them holds more than a page of files.
 */
const KNOWN_ROOT_FOLDERS = [
  "aio-commerce-config",
  "audit",
  "installation",
  "lifecycle-app-state-snapshot",
  "lifecycle-attempt",
  "lifecycle-orchestration-state",
  "lifecycle-plan",
  "scope",
  "system",
  "uninstallation",
];

// biome-ignore lint/suspicious/noControlCharactersInRegex: Control characters are rejected on purpose.
const CONTROL_CHARACTERS_PATTERN = /[\u0000-\u001f\u007f]/u;
const QUOTED_ENCRYPTED_VALUE_PATTERN = /"enc:[^"]*(?<closingQuote>"|$)/gu;

/** A folder in the app data storage. Its path ends with a slash. */
export type AppDataFolderEntry = {
  type: "folder";
  name: string;
  path: string;
};

/** A file in the app data storage. */
export type AppDataFileEntry = {
  type: "file";
  name: string;
  path: string;
  size: number;
  lastModified: string;
};

/** An entry in the app data storage. */
export type AppDataEntry = AppDataFolderEntry | AppDataFileEntry;

/** The direct children of a folder in the app data storage. */
export type AppDataListing = {
  path: string;
  entries: AppDataEntry[];
  truncated: boolean;
};

/** The content of a file in the app data storage, with encrypted values masked. */
export type AppDataValue = {
  path: string;
  size: number;
  lastModified: string;
  truncated: boolean;
  format: "json" | "text";
  value: unknown;
};

/** Options for {@link readAppData}. */
export type ReadAppDataOptions = {
  maxBytes?: number;
  files?: Files;
};

/** Options for {@link listAppData}. */
export type ListAppDataOptions = {
  files?: Files;
};

/** Options for {@link writeAppData} and {@link deleteAppData}. */
export type WriteAppDataOptions = {
  files?: Files;
};

/** The new content of a file. JSON values are serialized, text is written as is. */
export type AppDataContent =
  | { format: "json"; value: unknown }
  | { format: "text"; value: string };

/** The result of deleting a file or a folder of the app data storage. */
export type AppDataDeletion = {
  path: string;
  deleted: number;
};

/** Error thrown when a new value cannot be written without losing data. */
export class AppDataValueError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "AppDataValueError";
  }
}

/** Error thrown when a path is not a valid app data path. */
export class AppDataPathError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "AppDataPathError";
  }
}

/**
 * Validates a relative app data path made of non empty segments.
 * @param path - The path without leading or trailing slash.
 */
function assertValidSegments(path: string) {
  if (path.length > MAX_PATH_LENGTH) {
    throw new AppDataPathError(
      `Path must not be longer than ${MAX_PATH_LENGTH} characters`,
    );
  }

  if (path.includes("\\") || CONTROL_CHARACTERS_PATTERN.test(path)) {
    throw new AppDataPathError("Path contains forbidden characters");
  }

  const segments = path.split("/");
  if (segments.some((s) => s === "" || s === "." || s === "..")) {
    throw new AppDataPathError("Path contains an invalid segment");
  }

  if (segments[0] === PUBLIC_FOLDER) {
    throw new AppDataPathError("Public files are not app data");
  }
}

/**
 * Normalizes a folder path. The root is the empty string; any other folder ends with a slash.
 * @param path - The folder path to normalize.
 */
export function normalizeAppDataFolder(path = "") {
  if (path === "" || path === "/") {
    return "";
  }

  if (path.startsWith("/")) {
    throw new AppDataPathError("Path must be relative");
  }

  const trimmed = path.endsWith("/") ? path.slice(0, -1) : path;
  assertValidSegments(trimmed);
  return `${trimmed}/`;
}

/**
 * Validates a file path.
 * @param path - The file path to validate.
 */
export function normalizeAppDataFile(path: string) {
  if (path === "" || path.startsWith("/") || path.endsWith("/")) {
    throw new AppDataPathError("Path must be a relative file path");
  }

  assertValidSegments(path);
  return path;
}

/**
 * Converts the last modified value returned by aio-lib-files into an ISO string.
 * @param value - The value to convert, a Date at runtime despite the declared type.
 */
function toIsoDate(value: unknown) {
  const date = new Date(value as string);
  return Number.isNaN(date.getTime()) ? String(value) : date.toISOString();
}

/**
 * Groups a flat recursive listing into the direct children of a folder.
 * @param folder - The normalized folder path.
 * @param files - The files under the folder.
 */
function toDirectChildren(folder: string, files: RemoteFileProperties[]) {
  const folders = new Map<string, AppDataFolderEntry>();
  const entries: AppDataFileEntry[] = [];

  for (const file of files) {
    const relative = file.name.slice(folder.length);
    const slash = relative.indexOf("/");

    if (slash === -1) {
      entries.push({
        lastModified: toIsoDate(file.lastModified),
        name: relative,
        path: file.name,
        size: file.contentLength,
        type: "file",
      });
    } else {
      const name = relative.slice(0, slash);
      folders.set(name, { name, path: `${folder}${name}/`, type: "folder" });
    }
  }

  const byName = (a: AppDataEntry, b: AppDataEntry) =>
    a.name.localeCompare(b.name);

  return [...[...folders.values()].sort(byName), ...entries.sort(byName)];
}

/**
 * Adds the known SDK folders that hold data but were cut from a truncated root listing.
 * @param files - The aio-lib-files client.
 * @param entries - The entries found in the first page.
 */
async function addKnownRootFolders(files: Files, entries: AppDataEntry[]) {
  const seen = new Set(entries.map((entry) => entry.name));
  const missing = KNOWN_ROOT_FOLDERS.filter((name) => !seen.has(name));
  const probes = await Promise.all(
    missing.map(async (name) => {
      const listed = await files.list(`${name}/`);
      return listed.length > 0 ? name : null;
    }),
  );

  const found: AppDataFolderEntry[] = probes
    .filter((name) => name !== null)
    .map((name) => ({ name, path: `${name}/`, type: "folder" }));

  const folders = [
    ...entries.filter((entry) => entry.type === "folder"),
    ...found,
  ].sort((a, b) => a.name.localeCompare(b.name));

  return [...folders, ...entries.filter((entry) => entry.type === "file")];
}

/**
 * Lists the direct children (folders and files) of a folder in the app data storage.
 *
 * aio-lib-files only returns the first page of a listing, so a folder with more files than a
 * page is reported as `truncated`. At the root the known SDK folders are always included.
 *
 * @param path - The folder to list, relative to the storage root. Defaults to the root.
 * @param options - Optional aio-lib-files client.
 */
export async function listAppData(
  path = "",
  options: ListAppDataOptions = {},
): Promise<AppDataListing> {
  const folder = normalizeAppDataFolder(path);
  const files = options.files ?? (await initFiles());

  const listed = await files.list(folder === "" ? "/" : folder);
  const privateFiles = listed.filter(
    (file) =>
      !(file.isPublic || file.name.startsWith(`${PUBLIC_FOLDER}/`)) &&
      file.name.startsWith(folder),
  );

  const truncated = privateFiles.length >= LIST_PAGE_SIZE;
  let entries = toDirectChildren(folder, privateFiles);

  if (truncated && folder === "") {
    entries = await addKnownRootFolders(files, entries);
  }

  return { entries, path: folder, truncated };
}

/**
 * Masks encrypted values in a text that may not be valid JSON.
 * @param text - The text to mask.
 */
function maskText(text: string) {
  if (text.startsWith(ENCRYPTED_PREFIX)) {
    return MASKED_VALUE;
  }

  return text.replace(
    QUOTED_ENCRYPTED_VALUE_PATTERN,
    (_, closingQuote: string) => `"${MASKED_VALUE}${closingQuote}`,
  );
}

/**
 * Recursively replaces every string that starts with the encryption prefix.
 * @param value - The parsed JSON value to mask.
 */
export function maskEncryptedValues(value: unknown): unknown {
  if (typeof value === "string") {
    return value.startsWith(ENCRYPTED_PREFIX) ? MASKED_VALUE : value;
  }

  if (Array.isArray(value)) {
    return value.map(maskEncryptedValues);
  }

  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        maskEncryptedValues(item),
      ]),
    );
  }

  return value;
}

/**
 * Parses the content of a file as JSON, falling back to text.
 * @param text - The file content.
 */
function parseContent(text: string): Pick<AppDataValue, "format" | "value"> {
  try {
    return { format: "json", value: maskEncryptedValues(JSON.parse(text)) };
  } catch {
    return { format: "text", value: maskText(text) };
  }
}

/**
 * Reads a file of the app data storage with encrypted values masked.
 *
 * JSON content is parsed. Files larger than `maxBytes` are cut and returned as text with
 * `truncated` set.
 *
 * @param path - The file to read, relative to the storage root.
 * @param options - The maximum number of bytes to return and an optional aio-lib-files client.
 * @returns The file content, or `null` when the file does not exist.
 */
export async function readAppData(
  path: string,
  options: ReadAppDataOptions = {},
): Promise<AppDataValue | null> {
  const filePath = normalizeAppDataFile(path);
  const { maxBytes = DEFAULT_APP_DATA_MAX_BYTES } = options;
  const files = options.files ?? (await initFiles());

  const [info] = await files.list(filePath);
  if (!info) {
    return null;
  }

  const metadata = {
    lastModified: toIsoDate(info.lastModified),
    path: filePath,
    size: info.contentLength,
  };

  if (info.contentLength > maxBytes) {
    const buffer = await files.read(filePath, { length: maxBytes });
    return {
      ...metadata,
      format: "text",
      truncated: true,
      value: maskText(buffer.toString("utf8")),
    };
  }

  const buffer = await files.read(filePath);
  return {
    ...metadata,
    ...parseContent(buffer.toString("utf8")),
    truncated: false,
  };
}

/**
 * Checks whether a value is a plain object.
 * @param value - The value to check.
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * Puts back the encrypted values that were masked when the value was read.
 *
 * A masked value is only restored when the original holds an encrypted value at the same
 * position. A masked value anywhere else would replace a secret with the placeholder, so it
 * is rejected.
 *
 * @param edited - The edited value, as JSON.
 * @param original - The stored value, as JSON and not masked.
 */
export function restoreMaskedValues(
  edited: unknown,
  original: unknown,
): unknown {
  if (edited === MASKED_VALUE) {
    if (
      typeof original === "string" &&
      (original.startsWith(ENCRYPTED_PREFIX) || original === MASKED_VALUE)
    ) {
      return original;
    }

    throw new AppDataValueError(
      "Masked values can only be kept where they were read",
    );
  }

  if (Array.isArray(edited)) {
    const items = Array.isArray(original) ? original : [];
    return edited.map((item, index) => restoreMaskedValues(item, items[index]));
  }

  if (isRecord(edited)) {
    const fields = isRecord(original) ? original : {};
    return Object.fromEntries(
      Object.entries(edited).map(([key, item]) => [
        key,
        restoreMaskedValues(item, fields[key]),
      ]),
    );
  }

  return edited;
}

/**
 * Serializes the new content of a file, keeping the encrypted values of the stored one.
 * @param stored - The stored content of the file.
 * @param content - The new content.
 */
function serializeContent(stored: string, content: AppDataContent) {
  if (content.format === "text") {
    if (maskText(stored) !== stored) {
      throw new AppDataValueError(
        "The file holds encrypted values and cannot be edited as text",
      );
    }

    return content.value;
  }

  let original: unknown;
  try {
    original = JSON.parse(stored);
  } catch {
    original = undefined;
  }

  return JSON.stringify(restoreMaskedValues(content.value, original));
}

/**
 * Replaces the content of an existing file of the app data storage.
 *
 * Masked values are restored from the stored file, so editing a file does not lose its
 * encrypted values.
 *
 * @param path - The file to write, relative to the storage root.
 * @param content - The new content.
 * @param options - Optional aio-lib-files client.
 * @returns The new content with encrypted values masked, or `null` when the file does not exist.
 */
export async function writeAppData(
  path: string,
  content: AppDataContent,
  options: WriteAppDataOptions = {},
): Promise<AppDataValue | null> {
  const filePath = normalizeAppDataFile(path);
  const files = options.files ?? (await initFiles());

  const [info] = await files.list(filePath);
  if (!info) {
    return null;
  }

  const stored = (await files.read(filePath)).toString("utf8");
  await files.write(filePath, serializeContent(stored, content));
  return readAppData(filePath, { files });
}

/**
 * Deletes a file, or a folder with everything in it when the path ends with a slash.
 * @param path - The file or folder to delete, relative to the storage root.
 * @param options - Optional aio-lib-files client.
 * @returns The number of deleted files, or `null` when nothing was found.
 */
export async function deleteAppData(
  path: string,
  options: WriteAppDataOptions = {},
): Promise<AppDataDeletion | null> {
  const target = path.endsWith("/")
    ? normalizeAppDataFolder(path)
    : normalizeAppDataFile(path);

  if (target === "") {
    throw new AppDataPathError("The root folder cannot be deleted");
  }

  const files = options.files ?? (await initFiles());
  const deleted = await files.delete(target);
  return deleted.length > 0 ? { deleted: deleted.length, path: target } : null;
}
