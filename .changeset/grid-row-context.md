---
"@adobe/aio-commerce-lib-admin-ui": minor
---

Keep the optional `rowContext` that Commerce sends with grid column requests in `parseGridRequest`, instead of dropping it. On the `newsletter` grid it carries each subscriber's `customer_id` (`null` for guests), keyed by row ID.
