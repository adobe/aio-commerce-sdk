# `ExtractParams\<T *extends* `string`\>`

```ts
type ExtractParams<T extends string> = T extends `${infer Before}/*` ? Simplify<ExtractNamedParams<Before> & {
  wild: string;
}> : ExtractNamedParams<T>;
```

Defined in: [actions/http/types.ts:85](https://github.com/adobe/aio-commerce-sdk/blob/3fe7d93ee65796c0e97b3e6bc1d3d00b336d400a/packages-private/runtime-utils/source/actions/http/types.ts#L85)

Extracts all route parameters from a path string, including both named parameters and wildcard segments.

## Type Parameters

| Type Parameter                                       |
| ---------------------------------------------------- |
| <a id="type-parameter-t"></a> `T` _extends_ `string` |

## Example

```ts
// Named parameters only
type Params1 = ExtractParams<"/users/:id/posts/:postId">; // { id: string; postId: string }

// Named parameters with wildcard
type Params2 = ExtractParams<"/api/:version/*">; // { version: string; wild: string }

// Optional parameter
type Params3 = ExtractParams<"/products/:category/:id?">; // { category: string; id?: string }
```
