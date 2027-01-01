import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

function normalizePrefix(value: string | undefined): string {
  const trimmed = (value ?? "").trim();
  if (!trimmed) return "/my-study/";
  let prefix = trimmed.replace(/\/+/g, "/");
  if (!prefix.startsWith("/")) prefix = `/${prefix}`;
  if (!prefix.endsWith("/")) prefix = `${prefix}/`;
  return prefix;
}

const prefix = normalizePrefix(process.env.MY_STUDY_PUBLIC_PREFIX);

export default defineConfig({
  base: prefix,
  build: {
    // Older workers may have cached the SPA fallback under index-*.js and .css.
    rolldownOptions: {
      output: {
        entryFileNames: "assets/app-[hash].js",
        assetFileNames: "assets/app-[name]-[hash][extname]",
      },
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      useCredentials: true,
      registerType: "autoUpdate",
      base: prefix,
      scope: prefix,
      manifest: {
        id: prefix,
        name: "My Study",
        short_name: "My Study",
        description: "Transkrypcja stron książek i przygotowanie źródła do NotebookLM",
        lang: "pl",
        start_url: prefix,
        scope: prefix,
        display: "standalone",
        background_color: "#f7f5ef",
        theme_color: "#0f766e",
        icons: [
          ...[192, 512].map((size) => ({
            src: prefix + "icon-" + size + ".png",
            sizes: size + "x" + size,
            type: "image/png",
          })),
          {
            src: `${prefix}icon.svg`,
            sizes: "any",
            type: "image/svg+xml",
            purpose: "any",
          },
        ],
      },
      workbox: {
        cacheId: "my-study-" + encodeURIComponent(prefix),
        navigateFallback: null,
        // Let the browser load the app directly, even during a worker update.
        globPatterns: ["**/*.{svg,png,ico}"],
      },
    }),
  ],
  server: {
    port: 5173,
    proxy: {
      [`${prefix}api`]: {
        target: "http://127.0.0.1:3000",
        changeOrigin: false,
      },
    },
  },
});
