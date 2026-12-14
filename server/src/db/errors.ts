// Postgres error code for "duplicate key value violates unique constraint".
const UNIQUE_VIOLATION = "23505";

// Drizzle wraps the driver's error, so look through the `cause` chain for the Postgres code.
export function isUniqueViolation(err: unknown): boolean {
  let current: unknown = err;
  for (let depth = 0; depth < 5 && typeof current === "object" && current !== null; depth++) {
    if ((current as { code?: unknown }).code === UNIQUE_VIOLATION) return true;
    current = (current as { cause?: unknown }).cause;
  }
  return false;
}
