import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['img/logo.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'AM BARBER · Barber Studio',
        short_name: 'AM BARBER',
        description: 'Book a cut at the private studio or at your door, and collect stamps toward a free one.',
        theme_color: '#040506',
        background_color: '#040506',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        scope: '/',
        lang: 'en',
        categories: ['lifestyle', 'business'],
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      // injectManifest: Vite compiles src/sw.ts; Workbox only injects the precache list.
      // (generateSW's own bundling step hangs on this Node/Windows toolchain.)
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      injectManifest: {
        // app shell and fonts (woff2 only; every browser that runs the worker supports it)
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
      },
    }),
  ],
  build: {
    target: 'es2022',
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
