import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "./schema.js";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is not set. Add it to server/.env (see .env.example).");
}

// A pool keeps a few connections open and shares them between requests,
// instead of opening a new (slow) connection for every query.
export const pool = new pg.Pool({ connectionString });

// Drizzle wraps the pool: we write queries in TypeScript, it turns them into SQL.
export const db = drizzle(pool, { schema });

// pg connects lazily (on the first query), so run a tiny query at startup
// to find out immediately if the URL, password or database is wrong.
export async function checkDatabaseConnection() {
  await pool.query("select 1");
}
