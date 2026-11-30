import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import basicSsl from '@vitejs/plugin-basic-ssl';

export default defineConfig({
  // HTTPS on the LAN so phones get GPS + installable PWA in dev (`npm run dev:phone`)
  plugins: [
    ...(process.env.CEPP_LAN_HTTPS ? [basicSsl()] : []),
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'favicon.svg',
        'apple-touch-icon.png',
        'icons/icon-192.png',
        'icons/icon-512.png',
        'icons/icon-maskable-192.png',
        'icons/icon-maskable-512.png',
        'icons/icon-192.svg',
        'icons/icon-512.svg',
        'images/cappadocia-cover.jpg',
        'images/cepp-logo-sky.jpg',
      ],
      manifest: {
        id: '/',
        name: 'Cepp: a friend who knows the city',
        short_name: 'Cepp',
        description:
          'A friend who knows the city. In your pocket. Works offline with on-device Gemini Nano and the cloud when you have signal.',
        theme_color: '#EDECE7',
        background_color: '#EDECE7',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/app',
        scope: '/',
        categories: ['travel', 'navigation', 'utilities'],
        icons: [
          {
            src: '/icons/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icons/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: '/icons/icon-maskable-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: '/icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: '/icons/icon-192.svg',
            sizes: '192x192',
            type: 'image/svg+xml',
            purpose: 'any',
          },
          {
            src: '/icons/icon-512.svg',
            sizes: '512x512',
            type: 'image/svg+xml',
            purpose: 'any',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,jpg,svg,woff2}'],
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        globIgnores: ['**/maps/**', '**/images/landing/**', '**/images/share.jpg'],
        navigateFallbackDenylist: [/^\/images\//, /^\/privacy/], // so the photo credits file opens, not the app shell
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/protomaps\.github\.io\/basemaps-assets\//,
            handler: 'CacheFirst',
            options: { cacheName: 'cepp-map-fonts', expiration: { maxEntries: 200 } },
          },
          {
            urlPattern: /\/images\/places\//,
            handler: 'CacheFirst',
            options: { cacheName: 'cepp-place-images' },
          },
        ],
      },
    }),
  ],
});
