import { defineConfig } from "@adobe/aio-commerce-lib-app/config";

export default defineConfig({
  businessConfig: {
    schema: [
      {
        default: "https://api.example.com",
        description: "Where the app sends orders.",
        label: "API URL",
        name: "api_url",
        type: "url",
      },
      { default: "", label: "API key", name: "api_key", type: "password" },
      {
        default: (options) => options[0].value,
        env: ["saas"],
        label: "Carrier",
        name: "carrier",
        options: () => [{ label: "Ground", value: "ground" }],
        selectionMode: "single",
        type: "dynamicList",
      },
    ],
  },
  metadata: {
    description: "An app.",
    displayName: "My App",
    id: "my-app",
    version: "1.0.0",
  },
});
