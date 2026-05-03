import { defineManifest } from "@crxjs/vite-plugin";
import pkg from "./package.json";

export default defineManifest({
  manifest_version: 3,
  name: "Data Gen",
  description: "Capture form data into the service worker and export to Excel.",
  version: pkg.version,
  action: {
    default_popup: "index.html",
    default_title: "Data Gen",
  },
  background: {
    service_worker: "src/background/service-worker.ts",
    type: "module",
  },
  permissions: [
    "storage",
    "downloads",
    "unlimitedStorage",
    "tabs",
    "cookies",
    "offscreen",
  ],
  host_permissions: [
    "https://p6-ap-author.samsung.com/*",
    "https://*.samsung.com/*",
  ],
  web_accessible_resources: [
    {
      resources: ["results.html"],
      matches: ["<all_urls>"],
    },
  ],
});
