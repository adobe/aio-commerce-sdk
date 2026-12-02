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

/** biome-ignore-all lint/performance/noBarrelFile: This is the public API for the storage entrypoint */

/**
 * This module exports core storage utilities for the AIO Commerce SDK.
 * @packageDocumentation
 */

export {
  AppDataPathError,
  AppDataValueError,
  DEFAULT_APP_DATA_MAX_BYTES,
  deleteAppData,
  listAppData,
  MASKED_VALUE,
  maskEncryptedValues,
  normalizeAppDataFile,
  normalizeAppDataFolder,
  readAppData,
  restoreMaskedValues,
  writeAppData,
} from "./app-data";
export {
  AppDbQueryError,
  DEFAULT_APP_DB_LIMIT,
  deleteAppDbDocument,
  exportAppDbDocuments,
  findAppDbDocuments,
  importAppDbDocuments,
  listAppDbCollections,
  MAX_APP_DB_LIMIT,
  MAX_APP_DB_SNAPSHOT_BATCH,
  replaceAppDbDocument,
} from "./app-db";
export { createCombinedStore } from "./combined-store";
export { createFilesStore } from "./files-store";
export { createStateStore } from "./state-store";

export type {
  AppDataContent,
  AppDataDeletion,
  AppDataEntry,
  AppDataFileEntry,
  AppDataFolderEntry,
  AppDataListing,
  AppDataValue,
  ListAppDataOptions,
  ReadAppDataOptions,
  WriteAppDataOptions,
} from "./app-data";
export type {
  AppDbCollection,
  AppDbCollections,
  AppDbConnectionOptions,
  AppDbDocument,
  AppDbDocuments,
  AppDbExport,
  AppDbImport,
  DeleteAppDbDocumentInput,
  ExportAppDbDocumentsQuery,
  FindAppDbDocumentsQuery,
  ImportAppDbDocumentsInput,
  ReplaceAppDbDocumentInput,
} from "./app-db";
export type {
  CombinedStoreOptions,
  FilesStoreOptions,
  KeyExtractor,
  KeyValueStore,
  PersistPredicate,
  StateStoreOptions,
} from "./types";
