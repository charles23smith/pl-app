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

// The calls the app makes to Google's sign-in service. An interface, so tests can pass a fake that
// needs no network.
export interface GoogleAuth {
  authUrl(opts: { redirectUri: string; state: string; codeChallenge: string; forceConsent: boolean }): string;
  exchangeCode(opts: { code: string; codeVerifier: string; redirectUri: string }): Promise<GoogleIdentity>;
  // Swaps the stored refresh token for a short-lived (about 1 hour) access token for the Sheets API.
  // Throws GoogleAccessRevokedError if the user has removed the app's access (or the token expired).
  accessToken(refreshToken: string): Promise<string>;
}

export class GoogleAccessRevokedError extends Error {
  constructor() {
    super("Google refresh token was revoked or has expired");
    this.name = "GoogleAccessRevokedError";
  }
}

// Google's file picker runs in the browser and needs two public values besides an access token.
export type PickerConfig = {
  apiKey: string; // a browser API key, restricted in Google Cloud to the Picker API and the app's addresses
  appId: string; // the Cloud project number: files picked are then shared with THIS app (drive.file)
};

export type GoogleSignInConfig = {
  auth: GoogleAuth;
  // Where the app is opened from, e.g. http://localhost:5173 and https://<laptop>.<tailnet>.ts.net.
  // Google is only ever told to send the user back to one of these (never to a Host header we were sent).
  appOrigins: string[];
  encryptionKey: Buffer;
  picker: PickerConfig | null; // null: importing from Sheets is off until the picker key is set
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

    async accessToken(refreshToken) {
      // A fresh client per call: credentials are per user, so they must never be shared between requests.
      const userClient = new OAuth2Client({ clientId, clientSecret });
      userClient.setCredentials({ refresh_token: refreshToken });
      try {
        const { token } = await userClient.getAccessToken();
        if (!token) throw new Error("Google returned no access token");
        return token;
      } catch (err) {
        if (isInvalidGrant(err)) throw new GoogleAccessRevokedError();
        throw err;
      }
    },
  };
}

// Google answers "invalid_grant" when a refresh token can't be used any more: the user removed the
// app's access in their Google account, changed their password, or the token expired (Testing mode
// apps get 7-day refresh tokens).
function isInvalidGrant(err: unknown): boolean {
  const data = (err as { response?: { data?: { error?: unknown } } })?.response?.data;
  return data?.error === "invalid_grant" || (err instanceof Error && err.message.includes("invalid_grant"));
}

// Reads the Google settings from server/.env. Returns null (Google sign-in turned off) if any is missing,
// so the app still runs with email/password only before the Google Cloud setup is done.
export function googleConfigFromEnv(env: NodeJS.ProcessEnv = process.env): GoogleSignInConfig | null {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, TOKEN_ENCRYPTION_KEY, APP_ORIGINS } = env;
  const { GOOGLE_PICKER_API_KEY, GOOGLE_PROJECT_NUMBER } = env;
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET) return null;
  const encryptionKey = parseEncryptionKey(TOKEN_ENCRYPTION_KEY);
  if (!encryptionKey) throw new Error("Google sign-in is configured but TOKEN_ENCRYPTION_KEY is missing");
  const appOrigins = (APP_ORIGINS ?? "http://localhost:5173")
    .split(",")
    .map((o) => new URL(o.trim()).origin); // normalises, and throws on a malformed entry at startup
  const picker =
    GOOGLE_PICKER_API_KEY && GOOGLE_PROJECT_NUMBER
      ? { apiKey: GOOGLE_PICKER_API_KEY, appId: GOOGLE_PROJECT_NUMBER }
      : null;
  return { auth: createGoogleAuth(GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET), appOrigins, encryptionKey, picker };
}

// PKCE: a one-time secret (verifier) stays on our side; Google only sees its SHA-256 (challenge).
// When the code comes back, the token request must include the verifier, so an intercepted code is useless.
export function createPkcePair(): { verifier: string; challenge: string } {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  return { verifier, challenge };
}
