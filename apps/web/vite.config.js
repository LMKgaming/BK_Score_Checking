import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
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
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:3001",
        changeOrigin: true,
      },
    },
  },
});
