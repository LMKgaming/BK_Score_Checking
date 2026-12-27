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
    },
  },
});
