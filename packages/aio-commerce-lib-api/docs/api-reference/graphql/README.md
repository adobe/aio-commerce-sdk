# `graphql`: Module

## Classes

| Class                                                   | Description                                           |
| ------------------------------------------------------- | ----------------------------------------------------- |
| [CommerceGraphQLError](classes/CommerceGraphQLError.md) | An error that a Commerce GraphQL request failed with. |

## Type Aliases

| Type Alias                                                                                 | Description                                                                                                                                                                                                                                                                                    |
| ------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [CommerceGraphQLClient](type-aliases/CommerceGraphQLClient.md)                             | Defines a client for one GraphQL API of a Commerce instance.                                                                                                                                                                                                                                   |
| [CommerceGraphQLConfig](type-aliases/CommerceGraphQLConfig.md)                             | Defines the configuration of a Commerce GraphQL client.                                                                                                                                                                                                                                        |
| [CommerceGraphQLConfigPaaS](type-aliases/CommerceGraphQLConfigPaaS.md)                     | Defines the configuration of a client for the GraphQL API of a PaaS instance, with credentials or without.                                                                                                                                                                                     |
| [CommerceGraphQLConfigSaaSAdmin](type-aliases/CommerceGraphQLConfigSaaSAdmin.md)           | Defines the configuration of a client for the Admin GraphQL API of a SaaS instance, which takes an IMS token.                                                                                                                                                                                  |
| [CommerceGraphQLConfigSaaSStorefront](type-aliases/CommerceGraphQLConfigSaaSStorefront.md) | Defines the configuration of a client for the GraphQL API of a SaaS instance's storefront, which takes no credentials.                                                                                                                                                                         |
| [CommerceGraphQLErrorCode](type-aliases/CommerceGraphQLErrorCode.md)                       | Defines why a Commerce GraphQL request failed. A GraphQL error takes its code from the `category` extension of the response's first error. `HTTP` is an HTTP error without a GraphQL response, and `INVALID_RESPONSE` a successful answer that isn't a GraphQL response, such as a login page. |
| [CommerceGraphQLErrorOptions](type-aliases/CommerceGraphQLErrorOptions.md)                 | Defines the options of a [CommerceGraphQLError](classes/CommerceGraphQLError.md).                                                                                                                                                                                                              |
| [CommerceGraphQLResult](type-aliases/CommerceGraphQLResult.md)                             | Defines the result of a GraphQL request: its data, or the error that stopped it.                                                                                                                                                                                                               |
| [GraphQLRequest](type-aliases/GraphQLRequest.md)                                           | Defines a GraphQL request, as the body of a GraphQL POST.                                                                                                                                                                                                                                      |
| [GraphQLResponseError](type-aliases/GraphQLResponseError.md)                               | Defines an error in a GraphQL response.                                                                                                                                                                                                                                                        |

## Functions

| Function                                        | Description                                                                                         |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| [commerceGraphQL](functions/commerceGraphQL.md) | biome-ignore-all lint/performance/noBarrelFile: This is the entrypoint of the package's GraphQL API |
| [execute](functions/execute.md)                 | biome-ignore-all lint/performance/noBarrelFile: This is the entrypoint of the package's GraphQL API |
