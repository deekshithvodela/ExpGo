import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const rawBase = process.env.VITE_BASE_PATH || '/';
const basePath = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;

export default defineConfig({
  base: basePath,
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: [
        'favicon.svg',
        'pwa-192x192.svg',
        'pwa-512x512.svg',
        'placeholders/event-placeholder.svg',
        'placeholders/stamp-placeholder.svg',
        'cards/hero-male.webp',
        'cards/hero-female.webp',
      ],
      manifest: {
        name: 'KRITI Delegate Experience Platform',
        short_name: 'KRITI KMC',
        description: 'Official delegate experience, campus map, stamps & hospitality platform for KRITI at Kakatiya Medical College.',
        theme_color: '#0f172a',
        background_color: '#0b1120',
        display: 'standalone',
        orientation: 'portrait',
        start_url: basePath,
        icons: [
          {
            src: `${basePath}pwa-192x192.svg`,
            sizes: '192x192',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
          {
            src: `${basePath}pwa-512x512.svg`,
            sizes: '512x512',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,webp}'],
        navigateFallback: `${basePath}index.html`,
        navigateFallbackDenylist: [/^\/api\//, /^\/functions\//, /^\/rest\//, /^\/auth\//],
        runtimeCaching: [
          {
            urlPattern: ({ url }) =>
              url.pathname.includes('/rest/v1/') ||
              url.pathname.includes('/rpc/') ||
              url.pathname.includes('/functions/v1/') ||
              url.pathname.includes('/auth/v1/'),
            handler: 'NetworkOnly',
          },
        ],
      },
    }),
  ],
  build: {
    chunkSizeWarningLimit: 1100,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('maplibre-gl') || id.includes('@vis.gl/react-google-maps')) {
            return 'vendor-maps';
          }
          if (id.includes('three')) {
            return 'vendor-three';
          }
          if (id.includes('html5-qrcode') || id.includes('qrcode')) {
            return 'vendor-qr';
          }
          if (id.includes('jszip')) {
            return 'vendor-zip';
          }
          if (id.includes('react-router') || id.includes('react-dom') || id.includes('/react/')) {
            return 'vendor-react';
          }
          return undefined;
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/unit/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
  },
});

