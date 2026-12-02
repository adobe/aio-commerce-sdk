import { defineConfig } from "@adobe/aio-commerce-lib-app/config";

export default defineConfig({
  businessConfig: {
    schema: [
      { default: "", label: "Secret", name: "secret", type: "password" },
    ],
  },
  metadata: {
    description: "An app.",
    displayName: "My App",
    id: "my-app",
    version: "1.0.0",
  },
});
