import { defineConfig } from "@adobe/aio-commerce-lib-app/config";

export default defineConfig({
  metadata: {
    description:
      "A custom Adobe Commerce application. Fill description for your app.",
    displayName: "My App",
    id: "my-app",
    version: "1.0.0",
  },
  webhooks: [
    {
      description: "A webhook.",
      label: "Webhook",
      webhook: {
        batch_name: "my_app",
        hook_name: "my_hook",
        method: "POST",
        url: "https://example.com/webhook",
        webhook_method: "plugin.method",
        webhook_type: "after",
      },
    },
  ],
});
