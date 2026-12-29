import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Relative paths, so the site works at github.io/<any repo name>/ without changes here.
  base: './',
  server: { port: 5180, strictPort: true },
  preview: { port: 5181, strictPort: true },
  plugins: [
    react(),
    VitePWA({
      workbox: {
        globIgnores: ['**/*.wasm'],
        // The STEP reader is 7.6 MB, so it is only fetched, and then kept for offline use, the first time a STEP file is opened.
        runtimeCaching: [{ urlPattern: /\.wasm$/, handler: 'CacheFirst', options: { cacheName: 'step-reader', expiration: { maxEntries: 1 } } }],
      },
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Ceramics Calculator',
        short_name: 'Ceramics',
        description: 'Studio quantities for plaster, slip and glaze',
        lang: 'en-AU',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#eef1f4',
        theme_color: '#1f3f8f',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
    }),
  ],
  worker: { format: 'es' },
  test: { include: ['src/**/*.test.ts'] },
});
