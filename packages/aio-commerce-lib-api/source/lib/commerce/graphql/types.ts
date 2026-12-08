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

import type { ImsAuthProvider } from "@adobe/aio-commerce-lib-auth";
import type { KyInstance, Options } from "ky";
import type { JsonObject } from "type-fest";
import type { ImsAuthParamsWithOptionalScopes } from "#utils/auth/ims-scopes";
import type { PaaSClientParams } from "../types";
import type { CommerceGraphQLError } from "./error";

/** Defines what every Commerce GraphQL client configuration takes. */
export type CommerceGraphQLConfigBase = {
  /** The base URL of the Commerce instance: the PaaS store URL, or the SaaS API URL with the tenant ID. */
  baseUrl: string;

  /** The store view code sent in the `Store` header. Without it, Commerce uses the default store view. */
  store?: string;

  /** Options for the Ky instance that sends the requests, such as `timeout`. */
  fetchOptions?: Options;
};

/** Defines the configuration of a client for the GraphQL API of a SaaS instance's storefront, which takes no credentials. */
export type CommerceGraphQLConfigSaaSStorefront = CommerceGraphQLConfigBase & {
  flavor: "saas";
  endpoint?: "storefront";
  auth?: never;
};

/** Defines the configuration of a client for the Admin GraphQL API of a SaaS instance, which takes an IMS token. */
export type CommerceGraphQLConfigSaaSAdmin = CommerceGraphQLConfigBase & {
  flavor: "saas";
  endpoint: "admin";
  auth: ImsAuthProvider | ImsAuthParamsWithOptionalScopes;
};

/** Defines the configuration of a client for the GraphQL API of a PaaS instance, with credentials or without. */
export type CommerceGraphQLConfigPaaS = CommerceGraphQLConfigBase & {
  flavor: "paas";
  endpoint?: "storefront";
  auth?: PaaSClientParams["auth"];
};

/** Defines the configuration of a Commerce GraphQL client. */
export type CommerceGraphQLConfig =
  | CommerceGraphQLConfigSaaSStorefront
  | CommerceGraphQLConfigSaaSAdmin
  | CommerceGraphQLConfigPaaS;

/** Defines a client for one GraphQL API of a Commerce instance. */
export type CommerceGraphQLClient = {
  /** The URL the client sends its requests to. */
  readonly url: string;

  /** The Ky instance that sends the requests, with the credentials and the `Store` header. */
  readonly http: KyInstance;
};

/** Defines a GraphQL request, as the body of a GraphQL POST. */
export type GraphQLRequest = {
  /** The GraphQL document. */
  query: string;

  /** The values of the document's variables. */
  variables?: Record<string, unknown>;

  /** The operation to run, when the document has more than one. */
  operationName?: string;
};

/** Defines an error in a GraphQL response. */
export type GraphQLResponseError = {
  message: string;
  locations?: { line: number; column: number }[];
  path?: (string | number)[];
  extensions?: JsonObject;
};

/** Defines the result of a GraphQL request: its data, or the error that stopped it. */
export type CommerceGraphQLResult =
  | {
      ok: true;

      /** The HTTP status of the response. */
      status: number;

      /** The `data` of the response. */
      data: unknown;

      /** The `extensions` of the response, when it has any. */
      extensions?: JsonObject;
    }
  | {
      ok: false;

      /** The HTTP status of the response. */
      status: number;

      /** Why the request failed, with the response's errors, partial data and body. */
      error: CommerceGraphQLError;
    };
