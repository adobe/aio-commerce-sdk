---
"@adobe/aio-commerce-lib-app": minor
---

`instanceof` on `AssociationRecordNotFoundError`, `PublishEventError`, `EventsDataNotInitializedError`, `ProviderNotFoundError` and `EventNotFoundError` now matches errors thrown by another copy of the library, such as a second installed version or a bundled build.
