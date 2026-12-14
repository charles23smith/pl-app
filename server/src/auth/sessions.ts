import { createHash, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { sessions, users } from "../db/schema.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const SESSION_TTL_MS = 30 * DAY_MS;
// Sliding expiry: when a session in use has less than this left, push it back out to 30 days.
// Active users stay logged in; a session only dies after ~30 days of not opening the app.
const RENEW_WHEN_LEFT_MS = 15 * DAY_MS;

export type SessionUser = { id: number; email: string };

// Only the SHA-256 of the token is stored, so someone reading the database can't use it to log in.
// (A fast hash is fine here: the token is 256 random bits, so it can't be guessed. Slow hashing
// like bcrypt is only needed for low-entropy secrets such as passwords.)
function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: number): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.insert(sessions).values({ id: hashToken(token), userId, expiresAt });
  return { token, expiresAt };
}

// Returns the logged-in user, or null if the token is unknown or expired.
// `renewedUntil` is set when the expiry was extended, so the caller can refresh the cookie too.
export async function validateSession(
  token: string,
): Promise<{ user: SessionUser; renewedUntil?: Date } | null> {
  const id = hashToken(token);
  const [row] = await db
    .select({ id: users.id, email: users.email, expiresAt: sessions.expiresAt })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(eq(sessions.id, id));

  if (!row) return null;

  const timeLeft = row.expiresAt.getTime() - Date.now();
  if (timeLeft <= 0) {
    await db.delete(sessions).where(eq(sessions.id, id)); // tidy up the dead session
    return null;
  }

  const user = { id: row.id, email: row.email };
  if (timeLeft < RENEW_WHEN_LEFT_MS) {
    const renewedUntil = new Date(Date.now() + SESSION_TTL_MS);
    await db.update(sessions).set({ expiresAt: renewedUntil }).where(eq(sessions.id, id));
    return { user, renewedUntil };
  }
  return { user };
}

export async function deleteSession(token: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.id, hashToken(token)));
}
