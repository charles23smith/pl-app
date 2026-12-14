import { createHash, randomBytes } from "node:crypto";
import { CodeChallengeMethod, OAuth2Client } from "google-auth-library";
import { parseEncryptionKey } from "./tokenCrypto.js";

// What the app asks Google for:
// - openid, email, profile: who the user is (Google's id for them, their email)
// - drive.file: access ONLY to files the user picks in Google's file picker (#44), not the rest of
//   their Drive. Non-sensitive scope: no Google app verification needed, and it also allows writing
//   results back to the sheet later.
export const GOOGLE_SCOPES = ["openid", "email", "profile", "https://www.googleapis.com/auth/drive.file"];

export type GoogleIdentity = {
  sub: string; // Google's permanent account id
  email: string;
  emailVerified: boolean;
  refreshToken: string | null; // only sent on first consent (or when consent is asked again)
};

// The two calls the app makes to Google. An interface, so tests can pass a fake that needs no network.
export interface GoogleAuth {
  authUrl(opts: { redirectUri: string; state: string; codeChallenge: string; forceConsent: boolean }): string;
  exchangeCode(opts: { code: string; codeVerifier: string; redirectUri: string }): Promise<GoogleIdentity>;
}

export type GoogleSignInConfig = {
  auth: GoogleAuth;
  // Where the app is opened from, e.g. http://localhost:5173 and https://<laptop>.<tailnet>.ts.net.
  // Google is only ever told to send the user back to one of these (never to a Host header we were sent).
  appOrigins: string[];
  encryptionKey: Buffer;
};

export function createGoogleAuth(clientId: string, clientSecret: string): GoogleAuth {
  const client = new OAuth2Client({ clientId, clientSecret });
  return {
    authUrl: ({ redirectUri, state, codeChallenge, forceConsent }) =>
      client.generateAuthUrl({
        redirect_uri: redirectUri,
        scope: GOOGLE_SCOPES,
        access_type: "offline", // ask for a refresh token, so the server can reach the sheet later
        state,
        code_challenge: codeChallenge,
        code_challenge_method: CodeChallengeMethod.S256,
        // Google only returns a refresh token on the consent screen. Normally just let the user pick
        // an account; force the consent screen when we have no refresh token stored for them yet.
        prompt: forceConsent ? "consent" : "select_account",
      }),

    async exchangeCode({ code, codeVerifier, redirectUri }) {
      const { tokens } = await client.getToken({ code, codeVerifier, redirect_uri: redirectUri });
      if (!tokens.id_token) throw new Error("Google returned no ID token");
      // Checks the ID token's signature, that it was issued for OUR client id, by Google, and hasn't expired.
      const ticket = await client.verifyIdToken({ idToken: tokens.id_token, audience: clientId });
      const payload = ticket.getPayload();
      if (!payload?.sub || !payload.email) throw new Error("Google ID token has no sub or email");
      return {
        sub: payload.sub,
        email: payload.email.toLowerCase(),
        emailVerified: payload.email_verified === true,
        refreshToken: tokens.refresh_token ?? null,
      };
    },
  };
}

// Reads the Google settings from server/.env. Returns null (Google sign-in turned off) if any is missing,
// so the app still runs with email/password only before the Google Cloud setup is done.
export function googleConfigFromEnv(env: NodeJS.ProcessEnv = process.env): GoogleSignInConfig | null {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, TOKEN_ENCRYPTION_KEY, APP_ORIGINS } = env;
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) return null;
  const encryptionKey = parseEncryptionKey(TOKEN_ENCRYPTION_KEY);
  if (!encryptionKey) throw new Error("Google sign-in is configured but TOKEN_ENCRYPTION_KEY is missing");
  const appOrigins = (APP_ORIGINS ?? "http://localhost:5173")
    .split(",")
    .map((o) => new URL(o.trim()).origin); // normalises, and throws on a malformed entry at startup
  return { auth: createGoogleAuth(GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET), appOrigins, encryptionKey };
}

// PKCE: a one-time secret (verifier) stays on our side; Google only sees its SHA-256 (challenge).
// When the code comes back, the token request must include the verifier, so an intercepted code is useless.
export function createPkcePair(): { verifier: string; challenge: string } {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}
