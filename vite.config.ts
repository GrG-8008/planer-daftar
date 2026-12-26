import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  base: "./",
  server: { strictPort: true },
  build: {
    target: "chrome130",
    outDir: "dist",
    emptyOutDir: true,
  },
});
