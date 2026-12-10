import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';
import { VitePWA } from 'vite-plugin-pwa';

const stagingHtml = {
  name: 'staging-html',
  transformIndexHtml(html: string) {
    return html
      .replace('<title>Nouveau</title>', '<title>Nouveau (staging)</title>\n<meta name="robots" content="noindex, nofollow">')
      .replace('<script type="module"', '<script src="config.js"></script>\n<script type="module"');
  },
};

export default defineConfig(({ mode }) => ({
  base: './',
  build: { outDir: mode === 'staging' ? 'dist-staging' : 'dist' },
  define: { __BUILD_DATE__: JSON.stringify(new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Lagos' })) },
  plugins: [
    preact(),
    ...(mode === 'staging' ? [stagingHtml] : []),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icon-180.png', 'baba-segi-cover.jpg', 'brand/*.svg'],
      manifest: {
        name: 'Nouveau',
        short_name: 'Nouveau',
        description: 'Read together, wherever you are.',
        theme_color: '#28326F',
        background_color: '#FFFFFF',
        display: 'standalone',
        start_url: './',
        scope: './',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,jpg,woff2}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        globIgnores: ['config.js'],
        runtimeCaching: [{ urlPattern: /config\.js$/, handler: 'NetworkFirst' }],
      },
    }),
  ],
}));
