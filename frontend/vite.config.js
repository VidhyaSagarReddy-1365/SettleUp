import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

/**
 * Vite configuration for SettleUp React SPA.
 * - `npm run dev` serves on port 5173 and proxies `/api` requests to Spring Boot (:8080).
 * - `npm run build` outputs the compiled bundle into Spring Boot's `src/main/resources/static/`
 *   so `./mvnw spring-boot:run` serves both API and React frontend on port 8080.
 */
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:8080",
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: "../src/main/resources/static",
    emptyOutDir: true,
  },
});
