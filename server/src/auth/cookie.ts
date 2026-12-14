import type { CookieOptions, Request, Response } from "express";

export const SESSION_COOKIE = "sid";

const baseOptions: CookieOptions = {
  httpOnly: true, // page JavaScript can't read it, so an XSS bug can't steal the token
  sameSite: "lax", // not sent on cross-site POSTs, which blocks CSRF on our state-changing routes
  secure: process.env.NODE_ENV === "production", // HTTPS-only in production (localhost is plain HTTP)
  path: "/",
};

export function setSessionCookie(res: Response, token: string, expiresAt: Date): void {
  res.cookie(SESSION_COOKIE, token, { ...baseOptions, expires: expiresAt });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE, baseOptions);
}

export function readSessionCookie(req: Request): string | undefined {
  const value: unknown = req.cookies?.[SESSION_COOKIE];
  return typeof value === "string" && value.length > 0 ? value : undefined;
}
