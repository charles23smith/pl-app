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
    // Loopback only, on purpose. `vite --host` would serve the app to every network the laptop
    // joins (café Wi-Fi included). The phone gets in through `tailscale serve`, which forwards
    // tailnet-only HTTPS traffic to this address. 127.0.0.1 rather than "localhost", which on
    // Windows can resolve to IPv6 ::1 only, where tailscale serve wouldn't find it.
    host: '127.0.0.1',
    // Forward /api/* to the Express server so the browser only ever talks to one origin
    // (no CORS needed, and cookies work). /api/health → http://127.0.0.1:3000/health
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:3000',
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
    // Vite rejects requests whose Host header it doesn't know (DNS-rebinding protection).
    // Allow this laptop's Tailscale name: https://<laptop>.<tailnet>.ts.net
    allowedHosts: ['.ts.net'],
  },
  // `vite preview` (production build) reuses server.host and server.allowedHosts by default.
})
