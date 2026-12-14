import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const THEME_COLOR = '#0f172a'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    // Makes the app installable: generates the web app manifest and a service worker.
    VitePWA({
      // When a new version is deployed, the service worker updates itself; the next launch runs it.
      registerType: 'autoUpdate',
      // Send cookies when fetching the manifest. Needed behind tunnels/proxies that gate access with a
      // cookie (e.g. VS Code dev tunnels' warning page); otherwise the phone gets HTML, not the manifest.
      useCredentials: true,
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'pl-app',
        short_name: 'pl-app', // shown under the home-screen icon
        description: 'Powerlifting training log',
        start_url: '/',
        scope: '/',
        display: 'standalone', // full-screen, no browser address bar
        orientation: 'portrait',
        theme_color: THEME_COLOR,
        background_color: THEME_COLOR, // splash screen colour while the app loads
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          // The barbell sits inside the central safe zone, so Android can crop it to any shape.
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Cache only the app shell (HTML/JS/CSS/icons) so launches are fast. No runtime caching is
        // configured, so API responses are never cached: workout data always comes fresh from the server.
        globPatterns: ['**/*.{js,css,html,svg,png}'],
        // Never answer /api requests with the cached index.html.
        navigateFallbackDenylist: [/^\/api/],
      },
    }),
  ],
  server: {
    // Forward /api/* to the Express server so the browser only ever talks to one origin
    // (no CORS needed, and cookies work). /api/health → http://localhost:3000/health
    proxy: {
      '/api': {
        target: 'http://localhost:3000',
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
    // Lets an HTTPS tunnel (for testing the install on a real phone) reach the dev/preview server:
    // Cloudflare quick tunnels, or VS Code's Ports tab (dev tunnels).
    allowedHosts: ['.trycloudflare.com', '.devtunnels.ms'],
  },
})
