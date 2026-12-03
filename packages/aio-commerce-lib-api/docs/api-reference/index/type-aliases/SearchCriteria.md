# `SearchCriteria`

```ts
type SearchCriteria = Pagination & {
  filterGroups?: SearchFilter[][];
  sortOrders?: SortOrder[];
};
```

Defined in: [aio-commerce-lib-api/source/lib/commerce/search-criteria/types.ts:110](https://github.com/adobe/aio-commerce-sdk/blob/5164ca1d8ea34f9487b679fadd8983198b153f8b/packages/aio-commerce-lib-api/source/lib/commerce/search-criteria/types.ts#L110)

A declarative description of an Adobe Commerce REST search query.

Serialize it with [buildSearchCriteria](../functions/buildSearchCriteria.md).

## Type Declaration

### filterGroups?

```ts
filterGroups?: SearchFilter[][];
```

The filters to apply. The outer array is AND-ed together, while the filters in each inner array are OR-ed.

### sortOrders?

```ts
sortOrders?: SortOrder[];
```

The sorts to apply, in order of precedence.
