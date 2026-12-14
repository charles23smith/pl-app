import { eq } from "drizzle-orm";
import { GoogleAccessRevokedError, type GoogleSignInConfig } from "../auth/google.js";
import { decryptToken } from "../auth/tokenCrypto.js";
import { db } from "../db/index.js";
import { users } from "../db/schema.js";
import { HttpError } from "../errors.js";

// The client checks for this exact status to offer "Sign in with Google" instead of a plain error.
export const NEEDS_GOOGLE_STATUS = 403;

// A short-lived Google access token for this user, made from their stored (encrypted) refresh token.
// The refresh token itself never leaves the server.
export async function googleAccessToken(config: GoogleSignInConfig, userId: number): Promise<string> {
  const [user] = await db
    .select({ refreshToken: users.googleRefreshToken })
    .from(users)
    .where(eq(users.id, userId));
  if (!user?.refreshToken) {
    // Accounts made with email + password have no Google token until they sign in with Google once.
    throw new HttpError(NEEDS_GOOGLE_STATUS, "Sign in with Google to import from Google Sheets.");
  }

  try {
    return await config.auth.accessToken(decryptToken(user.refreshToken, config.encryptionKey));
  } catch (err) {
    if (err instanceof GoogleAccessRevokedError) {
      // Useless from now on: forget it, so the next Google sign-in asks for consent and stores a new one.
      await db.update(users).set({ googleRefreshToken: null }).where(eq(users.id, userId));
      throw new HttpError(NEEDS_GOOGLE_STATUS, "Your Google access has expired. Sign in with Google again.");
    }
    throw new HttpError(502, "Couldn't reach Google. Try again.");
  }
}
