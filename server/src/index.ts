import "dotenv/config"; // loads server/.env into process.env before anything else runs
import { createApp } from "./app.js";
import { checkDatabaseConnection } from "./db/index.js";

const port = Number(process.env.PORT ?? 3000);

// Fail fast: refuse to start if the database is unreachable.
try {
  await checkDatabaseConnection();
  console.log("Database connected");
} catch (err) {
  console.error("Could not connect to the database. Check DATABASE_URL in server/.env and that Postgres is running.");
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
}

createApp().listen(port, () => {
  console.log(`Server listening on http://localhost:${port}`);
});
