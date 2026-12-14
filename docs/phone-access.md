# Use the dev app on your phone (any Wi-Fi or cellular)

The app, API and database only listen on this computer (`127.0.0.1`). The phone reaches the app
through [Tailscale](https://tailscale.com), a private network between your own devices:

```
phone ──Tailscale (encrypted)──▶ laptop: tailscale serve (HTTPS :443)
                                   └──▶ Vite 127.0.0.1:5173 ──/api──▶ Express 127.0.0.1:3000 ──▶ Postgres 127.0.0.1:5433
```

Only devices signed in to your tailnet can open it. Nobody else on the café Wi-Fi can, and nobody on the internet.

## One-time setup

1. Install Tailscale on the laptop (https://tailscale.com/download) and on the phone (App Store / Play Store).
   Sign in to **the same account** on both.
2. In the Tailscale admin console → **DNS**, make sure **MagicDNS** is on and enable **HTTPS certificates**.
   (`tailscale serve` will print a link to this page if it's needed.)

## Each time

```
npm run dev                      # from the repo root, as usual
tailscale serve --bg 5173        # in another terminal: share the dev server with your tailnet
tailscale serve status           # prints the address, e.g. https://my-laptop.tail1234.ts.net
```

Open that `https://….ts.net` address on the phone. Wi-Fi or cellular both work; the phone just needs Tailscale switched on.

Stop sharing: `tailscale serve reset`.

## Why this way (not `vite --host`)

- `vite --host` serves the app on every network the laptop joins (`0.0.0.0`), so anyone on the same Wi-Fi
  could open it. Here everything stays on `127.0.0.1`, and Tailscale is the only way in.
- `tailscale serve` gives a real HTTPS address. Service workers and "Add to Home Screen" need HTTPS, so the
  PWA can be installed from it.
- No Windows Firewall rule is needed: Tailscale handles the incoming connection itself.
- Never use `tailscale funnel` for this: funnel publishes to the whole internet.

## Testing the installable app

The dev server doesn't include the service worker. To test the installed PWA, serve the production build:

```
npm run build -w client
npm run preview -w client        # http://127.0.0.1:4173
tailscale serve --bg 4173
```
