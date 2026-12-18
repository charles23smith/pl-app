import { randomBytes, timingSafeEqual } from "node:crypto";
import { type Request, type Response, Router } from "express";
import { z } from "zod";
import { setSessionCookie } from "../auth/cookie.js";
import { createPkcePair, type GoogleIdentity, type GoogleSignInConfig } from "../auth/google.js";
import { signInWithGoogle } from "../auth/googleUsers.js";
import { createSession } from "../auth/sessions.js";
import { encryptToken } from "../auth/tokenCrypto.js";

// Sign in with Google (OAuth 2.0 authorization code flow + PKCE), mounted at /auth/google.
//
//   1. GET /auth/google           → remember a random `state` + PKCE verifier in a short-lived cookie,
//                                   send the browser to Google
//   2. Google                     → user picks an account and agrees
//   3. GET /auth/google/callback  → check `state`, swap the code for tokens (server to server),
//                                   find/link/create the user, start the usual session, go to the app
//
// Google's tokens never reach the browser: the app keeps using its own httpOnly `sid` session cookie.
// Every way out goes back to the app with ?login_error=<reason>, which the login screen explains.

// The browser reaches this server under /api (in dev Vite's proxy strips it; in production the API is
// mounted there), so URLs we hand to Google need it.
const API_PREFIX = "/api";
const CALLBACK_PATH = `${API_PREFIX}/auth/google/callback`;

const PENDING_COOKIE = "g_oauth";
const PENDING_MAX_AGE_MS = 10 * 60 * 1000; // the sign-in must finish within 10 minutes

type Pending = { state: string; verifier: string; consent: boolean };

const pendingShape = z.object({ state: z.string(), verifier: z.string(), consent: z.boolean() });
const callbackQuery = z.object({
  code: z.string().optional(),
  state: z.string().optional(),
  error: z.string().optional(), // e.g. "access_denied" when the user cancels
});

export function googleAuthRouter(config: GoogleSignInConfig | null) {
  const router = Router();

  router.get("/", (req, res) => {
    if (!config) return backToApp(res, "google_unavailable");

    const origin = matchOrigin(req, config.appOrigins);
    if (!origin) {
      // Opened as http://127.0.0.1:5173 but registered with Google as http://localhost:5173: move to the
      // registered address first, or the state cookie would be set on one host and missing on the other.
      const alias = loopbackAlias(req, config.appOrigins);
      // In dev the path arrived without /api (Vite's proxy strips it); in production it still has it.
      const path = req.originalUrl.startsWith(`${API_PREFIX}/`) ? req.originalUrl : API_PREFIX + req.originalUrl;
      if (alias) return res.redirect(alias + path);
      return backToApp(res, "google_failed");
    }

    const state = randomBytes(32).toString("base64url"); // ties the callback to this browser (stops forged logins)
    const { verifier, challenge } = createPkcePair();
    const consent = req.query.consent === "1";
    const pending: Pending = { state, verifier, consent };
    res.cookie(PENDING_COOKIE, Buffer.from(JSON.stringify(pending)).toString("base64url"), {
      httpOnly: true,
      // lax: the cookie IS sent on Google's top-level redirect back to us, but not on cross-site POSTs.
      sameSite: "lax",
      secure: origin.startsWith("https:"),
      path: "/",
      maxAge: PENDING_MAX_AGE_MS,
    });
    res.redirect(
      config.auth.authUrl({ redirectUri: origin + CALLBACK_PATH, state, codeChallenge: challenge, forceConsent: consent }),
    );
  });

  router.get("/callback", async (req, res) => {
    const pending = readPending(req);
    res.clearCookie(PENDING_COOKIE, { path: "/" }); // single use, whatever happens next
    if (!config) return backToApp(res, "google_unavailable");

    const query = callbackQuery.safeParse(req.query);
    if (!query.success) return backToApp(res, "google_failed");
    const { code, state, error } = query.data;
    if (error === "access_denied") return backToApp(res, "google_cancelled");
    if (error || !code || !state) return backToApp(res, "google_failed");
    // The state must match the one this browser was given in step 1. If not, this callback wasn't
    // started here (e.g. a link crafted to log the victim into the attacker's account).
    if (!pending || !sameString(state, pending.state)) return backToApp(res, "google_failed");

    const origin = matchOrigin(req, config.appOrigins);
    if (!origin) return backToApp(res, "google_failed");

    let identity: GoogleIdentity;
    try {
      identity = await config.auth.exchangeCode({
        code,
        codeVerifier: pending.verifier,
        redirectUri: origin + CALLBACK_PATH, // must be the same redirect URI as in step 1
      });
    } catch (err) {
      console.error("Google sign-in: code exchange failed:", err instanceof Error ? err.message : err);
      return backToApp(res, "google_failed");
    }

    const encrypted = identity.refreshToken ? encryptToken(identity.refreshToken, config.encryptionKey) : null;
    const result = await signInWithGoogle(identity, encrypted);
    if (!result.ok) return backToApp(res, result.reason);

    // No refresh token on file (Google only sends one on the consent screen): go round once more with
    // the consent screen, so the server can reach the sheet later. Only once, so it can never loop.
    if (!result.hasRefreshToken && !pending.consent) return res.redirect(`${API_PREFIX}/auth/google?consent=1`);

    // From here on it's the same 30-day session as a password login.
    const session = await createSession(result.user.id);
    setSessionCookie(res, session.token, session.expiresAt);
    res.redirect("/");
  });

  return router;
}

// Relative redirect: lands on the app at whatever address the browser is using.
function backToApp(res: Response, reason: string) {
  res.redirect(`/?login_error=${reason}`);
}

// The configured origin this request came in on (Vite's proxy keeps the browser's Host header).
// Only configured origins are ever used in URLs sent to Google, so a forged Host header gains nothing.
function matchOrigin(req: Request, origins: string[]): string | undefined {
  return origins.find((origin) => new URL(origin).host === req.headers.host);
}

function loopbackAlias(req: Request, origins: string[]): string | undefined {
  const port = /^(?:127\.0\.0\.1|\[::1\]):(\d+)$/.exec(req.headers.host ?? "")?.[1];
  return port ? origins.find((origin) => new URL(origin).host === `localhost:${port}`) : undefined;
}

function readPending(req: Request): Pending | null {
  const raw: unknown = req.cookies?.[PENDING_COOKIE];
  if (typeof raw !== "string") return null;
  try {
    const parsed = pendingShape.safeParse(JSON.parse(Buffer.from(raw, "base64url").toString("utf8")));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

// Constant-time comparison, so the check doesn't leak how many characters matched.
function sameString(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
