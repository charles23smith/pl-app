import "dotenv/config"; // loads server/.env into process.env before anything else runs
import { createApp } from "./app.js";
import { checkDatabaseConnection } from "./db/index.js";

const port = Number(process.env.PORT ?? 3000);
// Loopback only: the API is reached through the Vite proxy (or `tailscale serve`), never directly
// from the network. Without a host, Node listens on every interface, so anyone on the same Wi-Fi
// could call the API. Override with HOST=0.0.0.0 only when a deployment needs it.
const host = process.env.HOST ?? "127.0.0.1";

// Fail fast: refuse to start if the database is unreachable.
try {
  await checkDatabaseConnection();
  console.log("Database connected");
} catch (err) {
  console.error("Could not connect to the database. Check DATABASE_URL in server/.env and that Postgres is running.");
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
}

createApp().listen(port, host, () => {
  console.log(`Server listening on http://${host}:${port}`);
});
