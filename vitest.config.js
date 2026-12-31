import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    testTimeout: 15000,
    include: [
      "packages/*/test/**/*.test.{js,jsx}",
      "apps/*/test/**/*.test.{js,jsx}",
    ],
    environment: "node",
  },
});
