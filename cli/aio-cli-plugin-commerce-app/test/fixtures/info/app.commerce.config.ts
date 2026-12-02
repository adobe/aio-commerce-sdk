/*
 * Copyright 2026 Adobe. All rights reserved.
 * This file is licensed to you under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License. You may obtain a copy
 * of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software distributed under
 * the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR REPRESENTATIONS
 * OF ANY KIND, either express or implied. See the License for the specific language
 * governing permissions and limitations under the License.
 */

import { defineConfig } from "@adobe/aio-commerce-lib-app/config";

export default defineConfig({
  eventing: {
    commerce: [
      {
        events: [
          {
            description: "A customer logged in",
            fields: [{ name: "id" }],
            label: "Customer login",
            name: "observer.customer_login",
            runtimeActions: ["events/customer-login"],
          },
          {
            description: "A customer logged out",
            fields: [{ name: "id" }],
            label: "Customer logout",
            name: "observer.customer_logout",
            runtimeActions: ["events/customer-login"],
          },
        ],
        provider: { description: "Events of the app", label: "Provider" },
      },
    ],
  },
  metadata: {
    description: "An app.",
    displayName: "My App",
    id: "my-app",
    version: "1.0.0",
  },
  webhooks: [
    {
      description: "A webhook.",
      env: ["paas"],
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
