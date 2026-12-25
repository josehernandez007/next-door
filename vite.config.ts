import { defineConfig } from "vite";

/**
 * Plain single-page app: no server, no sign-in, no database.
 * `npm run build` writes a static copy to `www/`, which Capacitor puts
 * inside the iOS app. `base: "./"` keeps asset paths relative.
 */
export default defineConfig({
  base: "./",
  server: { host: "0.0.0.0", port: 8080 },
  preview: { host: "127.0.0.1", port: 8081 },
  build: { outDir: "www", emptyOutDir: true, assetsInlineLimit: 0 },
});
