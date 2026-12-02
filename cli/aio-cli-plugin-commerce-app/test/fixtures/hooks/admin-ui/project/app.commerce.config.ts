import { defineConfig } from "@adobe/aio-commerce-lib-app/config";

export default defineConfig({
  adminUi: {
    menu: {
      description: "Review and approve purchase requests from Commerce Admin.",
      id: "approval_dashboard",
      label: "Approval Dashboard",
    },
  },
  metadata: {
    description: "An app.",
    displayName: "My App",
    id: "my-app",
    version: "1.0.0",
  },
});
