import { defineConfig } from "@adobe/aio-commerce-lib-app/config";

export const id: string = "my-app";

export default defineConfig({
  metadata: {
    description: "An app.",
    displayName: "My App",
    id,
    version: "1.0.0",
  },
});
