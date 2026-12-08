# `CommerceGraphQLError`

Defined in: aio-commerce-lib-api/source/lib/commerce/graphql/error.ts:51

An error that a Commerce GraphQL request failed with.

## Extends

- `CommerceSdkErrorBase`

## Constructors

### Constructor

```ts
new CommerceGraphQLError(message: string, options: CommerceGraphQLErrorOptions): CommerceGraphQLError;
```

Defined in: aio-commerce-lib-api/source/lib/commerce/graphql/error.ts:66

Creates a new error of a Commerce GraphQL request.

#### Parameters

| Parameter | Type                                                                            | Description                                                              |
| --------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `message` | `string`                                                                        | What failed.                                                             |
| `options` | [`CommerceGraphQLErrorOptions`](../type-aliases/CommerceGraphQLErrorOptions.md) | The code, the HTTP status, the response's errors and data, and its body. |

#### Returns

`CommerceGraphQLError`

#### Overrides

`CommerceSdkErrorBase.constructor`

## Properties

### body

```ts
readonly body: unknown;
```

Defined in: aio-commerce-lib-api/source/lib/commerce/graphql/error.ts:59

---

### code

```ts
readonly code: CommerceGraphQLErrorCode;
```

Defined in: aio-commerce-lib-api/source/lib/commerce/graphql/error.ts:55

---

### data?

```ts
readonly data?: unknown;
```

Defined in: aio-commerce-lib-api/source/lib/commerce/graphql/error.ts:58

---

### errors

```ts
readonly errors: readonly GraphQLResponseError[];
```

Defined in: aio-commerce-lib-api/source/lib/commerce/graphql/error.ts:57

---

### status

```ts
readonly status: number;
```

Defined in: aio-commerce-lib-api/source/lib/commerce/graphql/error.ts:56

---

### traceId?

```ts
readonly traceId?: string;
```

Defined in: aio-commerce-lib-core/source/error/base-error.ts:86

#### Inherited from

`CommerceSdkErrorBase.traceId`

---

### \[BRAND\_KEY\]

```ts
readonly static [BRAND_KEY]: symbol;
```

Defined in: aio-commerce-lib-api/source/lib/commerce/graphql/error.ts:52

#### Overrides

`CommerceSdkErrorBase.[BRAND_KEY]`

---

### brandKey

```ts
readonly static brandKey: typeof BRAND_KEY = BRAND_KEY;
```

Defined in: aio-commerce-lib-core/source/error/base-error.ts:80

Key for the brand of an error class. When a subclass declares its own brand under this key, `instanceof` also
matches errors built by another copy of that subclass, for example one from another installed version.

#### Example

```ts
import { CommerceSdkErrorBase } from "@adobe/aio-commerce-lib-core/error";

class ApiError extends CommerceSdkErrorBase {
  static override readonly [CommerceSdkErrorBase.brandKey] = Symbol.for("my-app/ApiError");
}
```

#### Inherited from

`CommerceSdkErrorBase.brandKey`

## Accessors

### fullStack

#### Get Signature

```ts
get fullStack(): string;
```

Defined in: aio-commerce-lib-core/source/error/base-error.ts:161

Returns the full stack trace of the error and its causes.

##### Returns

`string`

#### Inherited from

`CommerceSdkErrorBase.fullStack`

---

### rootCause

#### Get Signature

```ts
get rootCause(): unknown;
```

Defined in: aio-commerce-lib-core/source/error/base-error.ts:174

Returns the root cause of the error.

##### Returns

`unknown`

#### Inherited from

`CommerceSdkErrorBase.rootCause`

## Methods

### toJSON()

```ts
toJSON(): {
  cause: unknown;
  message: string;
  name: string;
  stack: string;
  traceId: string | undefined;
};
```

Defined in: aio-commerce-lib-core/source/error/base-error.ts:189

Converts the error to a JSON-like representation.

#### Returns

```ts
{
  cause: unknown;
  message: string;
  name: string;
  stack: string;
  traceId: string | undefined;
}
```

##### cause

```ts
cause: unknown;
```

##### message

```ts
message: string;
```

##### name

```ts
name: string;
```

##### stack

```ts
stack: string;
```

##### traceId

```ts
traceId: string | undefined;
```

#### Inherited from

`CommerceSdkErrorBase.toJSON`

---

### toString()

```ts
toString(inspect?: boolean): string;
```

Defined in: aio-commerce-lib-core/source/error/base-error.ts:205

Returns a pretty string representation of the error. Outside Node.js, or on Node.js versions without `process.getBuiltinModule`, it returns the plain `Error` string.

#### Parameters

| Parameter  | Type      | Default value | Description                                                                          |
| ---------- | --------- | ------------- | ------------------------------------------------------------------------------------ |
| `inspect?` | `boolean` | `true`        | Whether to inspect the error (returns a more detailed string, useful for debugging). |

#### Returns

`string`

#### Inherited from

`CommerceSdkErrorBase.toString`

---

### \[hasInstance\]()

```ts
static [hasInstance](value: unknown): boolean;
```

Defined in: aio-commerce-lib-core/source/error/base-error.ts:130

Also matches errors built by another copy of the class, when the class declares its own brand under
[CommerceSdkErrorBase.brandKey](#brandkey).

#### Parameters

| Parameter | Type      |
| --------- | --------- |
| `value`   | `unknown` |

#### Returns

`boolean`

#### Inherited from

`CommerceSdkErrorBase.[hasInstance]`

---

### isSdkError()

```ts
static isSdkError(error: unknown): error is CommerceSdkErrorBase;
```

Defined in: aio-commerce-lib-core/source/error/base-error.ts:156

Checks if the error is any CommerceSdkErrorBase instance.

#### Parameters

| Parameter | Type      |
| --------- | --------- |
| `error`   | `unknown` |

#### Returns

`error is CommerceSdkErrorBase`

#### Example

```ts
class ValidationError extends CommerceSdkErrorBase {}
const err = new ValidationError("Invalid", {});

CommerceSdkErrorBase.isSdkError(err); // true
ValidationError.isSdkError(err); // true
CommerceSdkErrorBase.isSdkError(new Error("Regular")); // false
```

#### Inherited from

`CommerceSdkErrorBase.isSdkError`
