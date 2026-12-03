/*
 * Copyright 2025 Adobe. All rights reserved.
 * This file is licensed to you under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software distributed under
 * the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR REPRESENTATIONS
 * OF ANY KIND, either express or implied. See the License for the specific language
 * governing permissions and limitations under the License.
 */

import * as v from "valibot";

const BRAND_KEY: unique symbol = Symbol.for(
  "@adobe/aio-commerce-sdk/error-brand",
);

const INSTANCE_BRANDS: unique symbol = Symbol.for(
  "@adobe/aio-commerce-sdk/error-brands",
);

// An error or a `Set` from another realm fails `instanceof Error` and `instanceof Set`, so these schemas check shape.
const BrandSetSchema = v.object({ has: v.function() });
const ErrorSchema = v.custom<object>(
  (input) => Object.prototype.toString.call(input) === "[object Error]",
);

/** Defines the base options for {@link CommerceSdkErrorBase}. */
export type CommerceSdkErrorBaseOptions = ErrorOptions & {
  traceId?: string;
};

/**
 * Helper type to define custom error options.
 * @example
 * ```ts
 * type ValidationErrorOptions = CommerceSdkErrorOptions<{
 *   field: string;
 *   value: unknown;
 * }>;
 * ```
 */
export type CommerceSdkErrorOptions<
  T extends Record<string, unknown> = Record<string, unknown>,
> = CommerceSdkErrorBaseOptions & T;

/**
 * Base class for all the errors in the AIO Commerce SDK.
 * @example
 * ```ts
 * class ValidationError extends CommerceSdkErrorBase {
 *   constructor(message: string, options: ValidationErrorOptions) {
 *     super(message, options);
 *   }
 * }
 *
 * const err = new ValidationError("Invalid value", {
 *   tag: "ValidationError",
 *   field: "name",
 *   value: "John Doe",
 * });
 *
 * console.log(err.toJSON());
 * ```
 */
export abstract class CommerceSdkErrorBase extends Error {
  /**
   * Key for the brand of an error class. When a subclass declares its own brand under this key, `instanceof` also
   * matches errors built by another copy of that subclass, for example one from another installed version.
   * @example
   * ```ts
   * import { CommerceSdkErrorBase } from "@adobe/aio-commerce-lib-core/error";
   *
   * class ApiError extends CommerceSdkErrorBase {
   *   static override readonly [CommerceSdkErrorBase.brandKey] = Symbol.for("my-app/ApiError");
   * }
   * ```
   */
  public static readonly brandKey: typeof BRAND_KEY = BRAND_KEY;

  public static readonly [BRAND_KEY]: symbol = Symbol.for(
    "@adobe/aio-commerce-sdk/CommerceSdkErrorBase",
  );

  public readonly traceId?: string;

  /**
   * Constructs a new CommerceSdkErrorBase instance. This is an abstract class so you
   * should not instantiate it directly. Only invoke this constructor from a subclass.
   *
   * @param message - A human-friendly description of the error.
   * @param options - Optional error options (additional information).
   */
  public constructor(message: string, options?: CommerceSdkErrorBaseOptions) {
    const { traceId, ...baseOptions } = options ?? {};
    super(message, baseOptions);

    // See TypeScript example on: https://github.com/goldbergyoni/nodebestpractices/blob/master/sections/errorhandling/useonlythebuiltinerror.md#code-example--doing-it-even-better
    Object.setPrototypeOf(this, new.target.prototype);

    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, new.target);
    }

    // Automatically set the name based on the constructor name
    this.name = new.target.name || "CommerceSdkError";
    this.traceId = traceId;

    const brands = new Set([CommerceSdkErrorBase[BRAND_KEY]]);
    let target: typeof CommerceSdkErrorBase | null = new.target;

    // `Reflect.construct` can pass a `new.target` that doesn't extend this class.
    while (target !== null && target !== CommerceSdkErrorBase) {
      if (Object.hasOwn(target, BRAND_KEY)) {
        brands.add(target[BRAND_KEY]);
      }

      target = Object.getPrototypeOf(target);
    }

    Object.defineProperty(this, INSTANCE_BRANDS, { value: brands });
  }

  // biome-ignore-start lint/complexity/noThisInStatic: `this` is the class on the right of `instanceof`, which may be a subclass.
  /**
   * Also matches errors built by another copy of the class, when the class declares its own brand under
   * {@link CommerceSdkErrorBase.brandKey}.
   */
  public static [Symbol.hasInstance](value: unknown) {
    if (Function.prototype[Symbol.hasInstance].call(this, value)) {
      return true;
    }

    if (!(Object.hasOwn(this, BRAND_KEY) && v.is(ErrorSchema, value))) {
      return false;
    }

    const brands: unknown = Reflect.get(value, INSTANCE_BRANDS);
    return v.is(BrandSetSchema, brands) && brands.has(this[BRAND_KEY]) === true;
  }
  // biome-ignore-end lint/complexity/noThisInStatic: see above

  /**
   * Checks if the error is any CommerceSdkErrorBase instance.
   * @example
   * ```ts
   * class ValidationError extends CommerceSdkErrorBase {}
   * const err = new ValidationError("Invalid", {});
   *
   * CommerceSdkErrorBase.isSdkError(err); // true
   * ValidationError.isSdkError(err); // true
   * CommerceSdkErrorBase.isSdkError(new Error("Regular")); // false
   * ```
   */
  public static isSdkError(error: unknown): error is CommerceSdkErrorBase {
    return error instanceof CommerceSdkErrorBase;
  }

  /** Returns the full stack trace of the error and its causes. */
  public get fullStack() {
    let out = this.stack ?? "";
    let { cause } = this;

    while (cause instanceof Error) {
      out += `\nCaused by: ${cause.stack ?? cause.message}`;
      ({ cause } = cause);
    }

    return out;
  }

  /** Returns the root cause of the error. */
  public get rootCause() {
    let { cause } = this;

    while (cause) {
      if (typeof cause === "object" && cause !== null && "cause" in cause) {
        ({ cause } = cause);
      } else {
        break;
      }
    }

    return cause;
  }

  /** Converts the error to a JSON-like representation. */
  public toJSON() {
    // This is needed, otherwise JSON.stringify returns '{}' 🤡
    return {
      cause: this.cause,
      message: this.message,
      name: this.name,
      stack: this.fullStack,
      traceId: this.traceId,
    };
  }

  /**
   * Returns a pretty string representation of the error. Outside Node.js, or on Node.js versions without `process.getBuiltinModule`, it returns the plain `Error` string.
   *
   * @param inspect - Whether to inspect the error (returns a more detailed string, useful for debugging).
   */
  public toString(inspect = true) {
    // A static `node:util` import would stop this module from loading in browsers.
    const util = inspect
      ? globalThis.process?.getBuiltinModule?.("node:util")
      : undefined;

    if (util) {
      // This returns a pretty-printed string with more details than `toString`
      return util.inspect(this, {
        colors: true,
        depth: null,
        maxStringLength: Number.POSITIVE_INFINITY,
        sorted: true,
      });
    }

    return super.toString();
  }
}
