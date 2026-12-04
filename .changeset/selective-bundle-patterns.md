---
"@aio-commerce-sdk/config-tsdown": minor
---

The selective-bundle plugin bundles the declared packages whose names match its `bundle` list, and you can import it from `@aio-commerce-sdk/config-tsdown/selective-bundle`. `.build/package.json` declares the narrowest range of each dependency the bundled code still imports and keeps peers as peers, and the build fails when those ranges conflict. Each build clears `.build` first.
