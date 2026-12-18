import "dotenv/config"; // loads server/.env into process.env before anything else runs
import "./productionEnv.js"; // in production, stops here if a setting is missing (imported before anything reads one)
import { fileURLToPath } from "node:url";
import { createApp } from "./app.js";
import { googleConfigFromEnv } from "./auth/google.js";
import { checkDatabaseConnection } from "./db/index.js";
import { createSite } from "./site.js";

const production = process.env.NODE_ENV === "production";
const port = Number(process.env.PORT ?? 3000);
// Dev: loopback only. The API is reached through the Vite proxy (or `tailscale serve`), never directly
// from the network. Without a host, Node listens on every interface, so anyone on the same Wi-Fi
// could call the API.
// Production: every interface, because the host's router forwards HTTPS traffic to this port from
// outside the machine (it could never reach 127.0.0.1). HOST overrides either.
const host = process.env.HOST ?? (production ? "0.0.0.0" : "127.0.0.1");

// Fail fast: refuse to start if the database is unreachable.
try {
  await checkDatabaseConnection();
  console.log("Database connected");
} catch (err) {
  console.error("Could not connect to the database. Check DATABASE_URL in server/.env and that Postgres is running.");
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
}

// Google sign-in is optional: without GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET in .env it is simply off.
const google = googleConfigFromEnv();
console.log(
  google ? `Google sign-in on for ${google.appOrigins.join(", ")}` : "Google sign-in off (no GOOGLE_CLIENT_ID in .env)",
);
if (google && !google.picker) console.log("Sheets import off (no GOOGLE_PICKER_API_KEY / GOOGLE_PROJECT_NUMBER in .env)");

// Dev: just the API (Vite serves the app). Production: the built client too, with the API under /api.
const api = createApp({ google });
const clientDir = fileURLToPath(new URL("../../client/dist", import.meta.url)); // from src/ and dist/ alike
const server = production ? createSite(api, clientDir) : api;

server.listen(port, host, () => {
  console.log(`Server listening on http://${host}:${port}${production ? " (app and /api)" : ""}`);
});
