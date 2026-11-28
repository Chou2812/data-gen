import { defineManifest } from "@crxjs/vite-plugin";
import pkg from "./package.json";

const ICON_PATHS = {
  16: "icons/icon.png",
  32: "icons/icon.png",
  48: "icons/icon.png",
  128: "icons/icon.png",
};

export default defineManifest({
  manifest_version: 3,
  name: "Data Gen",
  description: "Capture form data into the service worker and export to Excel.",
  version: pkg.version,
  icons: ICON_PATHS,
  action: {
    default_popup: "popup.html",
    default_title: "Data Gen",
    default_icon: ICON_PATHS,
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
    "https://jira.secext.samsung.net/*",
  ],
  content_scripts: [
    {
      matches: [
        "https://chou2812.github.io/data-gen/",
        "https://chou2812.github.io/data-gen/index.html",
        "https://chou2812.github.io/data-gen/results/",
        "https://chou2812.github.io/data-gen/brief-results/",
      ],
      js: ["src/results/hosted.ts"],
    },
  ],
  web_accessible_resources: [
    {
      resources: ["results.html"],
      matches: ["https://chou2812.github.io/*"],
    },
  ],
});
