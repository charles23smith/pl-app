import { eq } from "drizzle-orm";
import { db } from "../db/index.js";
import { isUniqueViolation } from "../db/errors.js";
import { progression, users } from "../db/schema.js";
import { defaultProgressionRows } from "../defaults.js";
import type { GoogleIdentity } from "./google.js";
import type { SessionUser } from "./sessions.js";

export type GoogleSignInResult =
  | { ok: true; user: SessionUser; hasRefreshToken: boolean }
  | { ok: false; reason: "google_unverified" | "google_conflict" };

// Finds the account for a Google identity, linking or creating one if needed:
//   1. Google id seen before                      → that account
//   2. Email matches an account (and Google has verified the email) → link Google to it
//   3. Neither                                     → new account (no password)
// The email must be verified for 2 and 3: otherwise someone could claim an email they don't own,
// and take over (or squat) the account that uses it.
export async function signInWithGoogle(
  identity: GoogleIdentity,
  encryptedRefreshToken: string | null,
): Promise<GoogleSignInResult> {
  try {
    return await findLinkOrCreate(identity, encryptedRefreshToken);
  } catch (err) {
    // Two first-time sign-ins at the same moment can both try to create the account; the UNIQUE
    // constraint lets only one win. The other simply runs again and finds the account (case 1).
    if (isUniqueViolation(err)) return findLinkOrCreate(identity, encryptedRefreshToken);
    throw err;
  }
}

function findLinkOrCreate(identity: GoogleIdentity, token: string | null): Promise<GoogleSignInResult> {
  // Only overwrite the stored token when Google sent a new one (it doesn't on every sign-in).
  const tokenUpdate = token ? { googleRefreshToken: token } : {};

  return db.transaction(async (tx) => {
    const [known] = await tx
      .select({ id: users.id, email: users.email, token: users.googleRefreshToken })
      .from(users)
      .where(eq(users.googleSub, identity.sub));
    if (known) {
      if (token) await tx.update(users).set(tokenUpdate).where(eq(users.id, known.id));
      return { ok: true, user: { id: known.id, email: known.email }, hasRefreshToken: !!(token ?? known.token) };
    }

    if (!identity.emailVerified) return { ok: false, reason: "google_unverified" };

    const [sameEmail] = await tx
      .select({ id: users.id, email: users.email, googleSub: users.googleSub, token: users.googleRefreshToken })
      .from(users)
      .where(eq(users.email, identity.email));
    if (sameEmail) {
      // Already linked to a different Google account: don't silently swap which Google account owns it.
      if (sameEmail.googleSub) return { ok: false, reason: "google_conflict" };
      await tx
        .update(users)
        .set({ googleSub: identity.sub, ...tokenUpdate })
        .where(eq(users.id, sameEmail.id));
      return {
        ok: true,
        user: { id: sameEmail.id, email: sameEmail.email },
        hasRefreshToken: !!(token ?? sameEmail.token),
      };
    }

    const [created] = await tx
      .insert(users)
      .values({ email: identity.email, googleSub: identity.sub, googleRefreshToken: token })
      .returning({ id: users.id, email: users.email });
    await tx.insert(progression).values(defaultProgressionRows(created.id));
    return { ok: true, user: created, hasRefreshToken: !!token };
  });
}
