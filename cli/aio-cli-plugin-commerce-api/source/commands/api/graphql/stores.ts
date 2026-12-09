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

import { CommandError } from "@adobe/aio-cli-lib-commerce";
import * as v from "valibot";

import { parseBody } from "#lib/json";
import { requestFailed, unreachable } from "#lib/request";

import type { Diagnostics } from "@adobe/aio-cli-lib-commerce";
import type { AdobeCommerceHttpClient } from "@adobe/aio-commerce-lib-api";
import type { TokenSource } from "#lib/request";

/** The codes of a store view, its store and its website, as the user gave them. */
export type StoreCodes = {
  storeView?: string;
  store?: string;
  website?: string;
};

/** The store views in `store/storeViews`, with the ids of their store and website. */
const StoreViewsSchema = v.array(
  v.object({
    code: v.string(),
    id: v.number(),
    store_group_id: v.number(),
    website_id: v.number(),
  }),
);

/** The stores in `store/storeGroups`, with the id of their default store view. */
const StoresSchema = v.array(
  v.object({ code: v.string(), default_store_id: v.number(), id: v.number() }),
);

/** The websites in `store/websites`, with the id of their default store. */
const WebsitesSchema = v.array(
  v.object({ code: v.string(), default_group_id: v.number(), id: v.number() }),
);

/** The instance's lists of store views, stores and websites, empty when not read. */
type StoreLists = {
  views: v.InferOutput<typeof StoreViewsSchema>;
  stores: v.InferOutput<typeof StoresSchema>;
  websites: v.InferOutput<typeof WebsitesSchema>;
};

/** What each store level's flag names. */
const LEVELS = {
  store: "store",
  "store-view": "store view",
  website: "website",
} as const;

/**
 * The error of a store level the instance doesn't have.
 *
 * @param input - The flag that named it.
 * @param value - Its code.
 */
const unknownLevel = (input: keyof typeof LEVELS, value: string) =>
  new CommandError({
    code: "invalid-input",
    details: { input, value },
    exit: "usage",
    hint: `Check the ${LEVELS[input]}'s code.`,
    message: `The instance has no ${LEVELS[input]} ${value}.`,
  });

/**
 * Gets a REST list of the instance's stores.
 *
 * @param client - A REST client with the login.
 * @param path - The list's path, such as `store/websites`.
 * @param schema - The list's schema.
 * @param request - Where the client's token came from, and the command's diagnostics, which get
 * the issues of an answer that isn't such a list.
 *
 * @throws A {@link CommandError} `commerce-request-failed` For an HTTP error, or
 * `commerce-unreachable` When Commerce didn't answer, else a `ValiError` When the answer isn't
 * such a list, which the command reports as an unexpected error.
 */
async function readList<
  Schema extends
    | typeof StoreViewsSchema
    | typeof StoresSchema
    | typeof WebsitesSchema,
>(
  client: AdobeCommerceHttpClient,
  path: string,
  schema: Schema,
  { diagnostics, token }: { diagnostics: Diagnostics; token: TokenSource },
) {
  let response: Response;
  let text: string;

  try {
    response = await client.get(path);
    text = await response.text();
  } catch (error) {
    throw unreachable(error, { mayHaveChanged: false });
  }

  const body = parseBody(text);

  if (!response.ok) {
    throw requestFailed({
      body,
      status: response.status,
      statusText: response.statusText,
      token,
    });
  }

  const list = v.safeParse(schema, body);

  if (!list.success) {
    diagnostics.debug("A store list didn't match its schema", {
      issues: v.flatten(list.issues).nested,
      path,
    });
    throw new v.ValiError(list.issues);
  }

  return list.output;
}

/**
 * The store view, store or website of a list that has the code the user gave.
 *
 * @param list - The instance's list of that level.
 * @param input - The flag that named it.
 * @param value - Its code.
 *
 * @throws A {@link CommandError} `invalid-input` If the list has no such code.
 */
function findLevel<Level extends { code: string }>(
  list: readonly Level[],
  input: keyof typeof LEVELS,
  value: string,
) {
  const level = list.find(({ code }) => code === value);

  if (level === undefined) {
    throw unknownLevel(input, value);
  }

  return level;
}

/**
 * The store view the codes stand for: the one `--store-view` names, else the default store view
 * of the store `--store` names, else of the default store of the website `--website` names.
 *
 * @param codes - The codes the user gave, at least one of them.
 * @param lists - The lists the codes need.
 *
 * @returns The store view, or `undefined` when a default the lists name isn't in them.
 * @throws A {@link CommandError} `invalid-input` If the instance has no such store view, store or
 * website.
 */
function findStoreView(
  codes: StoreCodes,
  { views, stores, websites }: StoreLists,
) {
  if (codes.storeView !== undefined) {
    return findLevel(views, "store-view", codes.storeView);
  }

  const storeId =
    codes.store === undefined
      ? findLevel(websites, "website", codes.website ?? "").default_group_id
      : findLevel(stores, "store", codes.store).id;
  const store = stores.find(({ id }) => id === storeId);

  return views.find(({ id }) => id === store?.default_store_id);
}

/**
 * Fills in the codes of the store view, store and website that the user didn't give, from the
 * instance's REST lists of store views, stores and websites, reading only the lists it needs. A
 * store or a website stands for its default store view. A code the user gave wins.
 *
 * @param client - A REST client with the login.
 * @param codes - The codes the user gave, at least one of them.
 * @param request - Where the client's token came from, and the command's diagnostics.
 *
 * @returns The three codes, as far as the lists name them.
 * @throws A {@link CommandError} `invalid-input` If the instance has no such store view, store or
 * website.
 */
export async function inferStoreCodes(
  client: AdobeCommerceHttpClient,
  codes: StoreCodes,
  request: { diagnostics: Diagnostics; token: TokenSource },
) {
  const readStores = codes.store === undefined || codes.storeView === undefined;
  const readWebsites =
    codes.website === undefined ||
    (codes.storeView === undefined && codes.store === undefined);
  const [views, stores, websites] = await Promise.all([
    readList(client, "store/storeViews", StoreViewsSchema, request),
    readStores
      ? readList(client, "store/storeGroups", StoresSchema, request)
      : [],
    readWebsites
      ? readList(client, "store/websites", WebsitesSchema, request)
      : [],
  ]);
  const view = findStoreView(codes, { stores, views, websites });

  return {
    store:
      codes.store ?? stores.find(({ id }) => id === view?.store_group_id)?.code,
    storeView: codes.storeView ?? view?.code,
    website:
      codes.website ?? websites.find(({ id }) => id === view?.website_id)?.code,
  };
}

/**
 * The Catalog Service headers of a SaaS storefront request, for the codes that are set, as their
 * names are written.
 *
 * @param codes - The codes of the store view, its store and its website.
 */
export function catalogHeaders(codes: StoreCodes) {
  const pairs = [
    ["Magento-Store-View-Code", codes.storeView],
    ["Magento-Store-Code", codes.store],
    ["Magento-Website-Code", codes.website],
  ] as const;

  return pairs.flatMap(([name, value]): [string, string][] =>
    value === undefined ? [] : [[name, value]],
  );
}
