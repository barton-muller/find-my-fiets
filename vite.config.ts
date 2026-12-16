import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { execSync } from 'node:child_process';
import { BRAND } from './src/brand.ts';

const build = (() => {
  try { return execSync('git rev-parse --short HEAD').toString().trim(); } catch { return 'dev'; }
})();

// Content Security Policy as a meta tag (GitHub Pages cannot set headers). Scripts only from this site (wasm for the QR fallback),
// no connections out except this site, map tiles from OpenStreetMap.
const csp = (): Plugin => {
  const policy = [
    "default-src 'self'",
    "script-src 'self' 'wasm-unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://tile.openstreetmap.org",
    "connect-src 'self' blob: data:",
    "font-src 'self' data:",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join('; ');
  return {
    name: 'csp',
    apply: 'build',
    transformIndexHtml: { order: 'post', handler: (html) => html.replace('</title>', `</title>\n<meta http-equiv="Content-Security-Policy" content="${policy}" />`) },
  };
};

export default defineConfig({
  base: './',
  build: { rollupOptions: { input: { main: 'index.html', bench: 'bench.html' } } },
  worker: { format: 'es' }, // the QR worker loads the zxing code on demand
  define: { __BUILD__: JSON.stringify(build) },
  plugins: [
    react(),
    csp(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['apple-touch-icon.png', 'icon.svg'],
      manifest: {
        name: BRAND.name,
        short_name: BRAND.short,
        description: BRAND.tagline,
        theme_color: '#3f4f2f',
        background_color: '#fbfaf3',
        display: 'standalone',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
        ],
      },
      // The QR fallback wasm (1 MB) is not part of the install: it is cached the first time a device without BarcodeDetector needs it.
      workbox: { globPatterns: ['**/*.{js,css,html,svg,png}'], runtimeCaching: [{ urlPattern: /\.wasm$/, handler: 'CacheFirst', options: { cacheName: 'wasm' } }] },
    }),
  ],
});
