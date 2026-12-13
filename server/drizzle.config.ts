import "dotenv/config";
import { defineConfig } from "drizzle-kit";

// Settings for the drizzle-kit CLI (generate / migrate), not for the running server.
if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is not set. Add it to server/.env (see .env.example).");
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts", // where the table definitions live
  out: "./drizzle", // where generated migration files are written
  dbCredentials: { url: process.env.DATABASE_URL },
  strict: true, // ask before running anything destructive
  verbose: true, // print the SQL it runs
});
