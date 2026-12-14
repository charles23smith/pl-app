import type { Request, RequestHandler } from "express";
import { clearSessionCookie, readSessionCookie, setSessionCookie } from "../auth/cookie.js";
import { type SessionUser, validateSession } from "../auth/sessions.js";
import { HttpError } from "../errors.js";

// Put in front of any route that needs a logged-in user. Sets req.user, or responds 401.
export const requireAuth: RequestHandler = async (req, res, next) => {
  const token = readSessionCookie(req);
  if (!token) throw new HttpError(401, "Not logged in");

  const session = await validateSession(token);
  if (!session) {
    clearSessionCookie(res);
    throw new HttpError(401, "Session expired, please log in again");
  }

  if (session.renewedUntil) setSessionCookie(res, token, session.renewedUntil);
  req.user = session.user;
  next();
};

// For handlers behind requireAuth: returns req.user with a non-optional type.
// If it's missing, requireAuth wasn't added to the route: a bug, so a 500 is correct.
export function currentUser(req: Request): SessionUser {
  if (!req.user) throw new Error("currentUser() called on a route without requireAuth");
  return req.user;
}
