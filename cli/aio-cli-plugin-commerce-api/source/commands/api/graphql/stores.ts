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

import type { AdobeCommerceHttpClient } from "@adobe/aio-commerce-lib-api";

/** The codes of a store view, its store and its website, as the user gave them. */
export type StoreCodes = {
  storeView?: string;
  store?: string;
  website?: string;
};

/** A store view in `store/storeViews`, with the ids of its store and website. */
const StoreViewsSchema = v.array(
  v.object({
    code: v.string(),
    store_group_id: v.number(),
    website_id: v.number(),
  }),
);

/** A store or a website in `store/storeGroups` or `store/websites`. */
const CodesSchema = v.array(v.object({ code: v.string(), id: v.number() }));

/**
 * Gets a REST list of the instance's stores.
 *
 * @param client - A REST client with the login.
 * @param path - The list's path, such as `store/websites`.
 * @param schema - The list's schema.
 *
 * @returns The list, or an empty one when the answer isn't such a list.
 * @throws A {@link CommandError} `commerce-request-failed` For an HTTP error, or
 * `commerce-unreachable` When Commerce didn't answer.
 */
async function readList<
  Schema extends typeof StoreViewsSchema | typeof CodesSchema,
>(client: AdobeCommerceHttpClient, path: string, schema: Schema) {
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
    });
  }

  const list = v.safeParse(schema, body);
  return list.success ? list.output : [];
}

/**
 * Fills in the store and website codes of a store view that the user didn't give, from the
 * instance's REST lists of store views, stores and websites. A code the user gave wins.
 *
 * @param client - A REST client with the login.
 * @param codes - The codes the user gave, with the store view.
 *
 * @returns The three codes.
 * @throws A {@link CommandError} `invalid-input` If the instance has no such store view.
 */
export async function inferStoreCodes(
  client: AdobeCommerceHttpClient,
  codes: StoreCodes & { storeView: string },
) {
  const [views, stores, websites] = await Promise.all([
    readList(client, "store/storeViews", StoreViewsSchema),
    codes.store === undefined
      ? readList(client, "store/storeGroups", CodesSchema)
      : [],
    codes.website === undefined
      ? readList(client, "store/websites", CodesSchema)
      : [],
  ]);
  const view = views.find(({ code }) => code === codes.storeView);

  if (view === undefined) {
    throw new CommandError({
      code: "invalid-input",
      details: { input: "store-view", value: codes.storeView },
      exit: "usage",
      hint: "Check the store view's code, or pass --store and --website.",
      message: `The instance has no store view ${codes.storeView}.`,
    });
  }

  return {
    store:
      codes.store ?? stores.find(({ id }) => id === view.store_group_id)?.code,
    storeView: codes.storeView,
    website:
      codes.website ?? websites.find(({ id }) => id === view.website_id)?.code,
  };
}

/**
 * The Catalog Service headers of a SaaS storefront request, for the codes that are set.
 * @param codes - The codes of the store view, its store and its website.
 */
export function catalogHeaders(codes: StoreCodes) {
  const headers = new Headers();
  const pairs = [
    ["Magento-Store-View-Code", codes.storeView],
    ["Magento-Store-Code", codes.store],
    ["Magento-Website-Code", codes.website],
  ] as const;

  for (const [name, value] of pairs) {
    if (value !== undefined) {
      headers.set(name, value);
    }
  }

  return headers;
}
