import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";
import { VitePWA } from "vite-plugin-pwa";
import path from "path";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
  },
  plugins: [
    react(),
    // Service worker for the installed app (production builds only). It caches the app's own files
    // and nothing from /api, so no visitor data is stored on the device.
    VitePWA({
      registerType: "prompt", // never reload by itself: someone may be mid check-in
      injectRegister: false, // registered in src/registerServiceWorker.ts
      manifest: false, // public/manifest.webmanifest
      workbox: {
        globPatterns: ["**/*.{js,css,html,svg,png,woff2,webmanifest}"],
        navigateFallback: "/index.html",
        // The API, and any address with a dot (a file, never a page): let the server answer.
        navigateFallbackDenylist: [/^\/api(\/|$)/, /^[^?]*\./],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    outDir: "dist", // Explicitly set output directory
    emptyOutDir: true, // Clean the output directory before build
    sourcemap: false, // Disable sourcemaps for production (optional)
  },
}));