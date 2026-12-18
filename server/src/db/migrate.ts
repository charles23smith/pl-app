// Applies any new migrations in server/drizzle, then exits. Run on every deploy, before the server
// starts (npm run migrate). drizzle-orm's migrator rather than drizzle-kit, which is a dev-only
// package; both record what's applied in the same drizzle.__drizzle_migrations table, so a database
// migrated either way is up to date for the other. All pending migrations run in one transaction:
// if one fails, none are applied and the exit code stops the deploy.
import "dotenv/config";
import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { db, pool } from "./index.js";

// server/drizzle, from src/db (tsx) and dist/db (built) alike.
const migrationsFolder = fileURLToPath(new URL("../../drizzle", import.meta.url));

try {
  await migrate(db, { migrationsFolder });
  console.log("Migrations up to date");
} catch (err) {
  console.error("Migration failed:", err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  await pool.end();
}
