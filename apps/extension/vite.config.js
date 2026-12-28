import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function copyExtensionAssets() {
  return {
    name: "copy-extension-assets",
    closeBundle() {
      const dist = path.resolve(__dirname, "dist");
      fs.mkdirSync(dist, { recursive: true });
      fs.copyFileSync(
        path.resolve(__dirname, "manifest.json"),
        path.join(dist, "manifest.json")
      );
      fs.copyFileSync(
        path.resolve(__dirname, "src/service-worker.js"),
        path.join(dist, "service-worker.js")
      );
      fs.copyFileSync(
        path.resolve(__dirname, "src/content-mybk.js"),
        path.join(dist, "content-mybk.js")
      );
    },
  };
}

export default defineConfig({
  base: "./",
  plugins: [react(), copyExtensionAssets()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        sidepanel: path.resolve(__dirname, "sidepanel.html"),
        dashboard: path.resolve(__dirname, "dashboard.html"),
      },
      output: {
        manualChunks(id) {
          const normalized = id.replace(/\\/g, "/");
          if (/\/node_modules\/(react|react-dom|scheduler)\//.test(normalized)) {
            return "vendor-react";
          }
          if (/\/node_modules\/(motion|framer-motion|motion-dom|motion-utils)\//.test(normalized)) {
            return "vendor-motion";
          }
          if (/\/node_modules\/lucide-react\//.test(normalized)) {
            return "vendor-icons";
          }
          if (/\/packages\/core\//.test(normalized)) {
            return "bksc-core";
          }
        },
      },
    },
  },
});
