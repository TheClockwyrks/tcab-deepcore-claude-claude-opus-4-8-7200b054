import { defineConfig } from "vite";

// Relative base so the build works under any per-run sub-path (e.g. /runs/<id>/build/).
export default defineConfig({
  base: "./",
  build: {
    outDir: "dist",
    assetsInlineLimit: 0,
    target: "es2020",
  },
});
