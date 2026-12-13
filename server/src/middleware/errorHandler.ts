import type { ErrorRequestHandler, RequestHandler } from "express";
import { ZodError } from "zod";
import { HttpError } from "../errors.js";

// Registered after all routes: any request that reaches it matched no route.
export const notFound: RequestHandler = (_req, _res, next) => {
  next(new HttpError(404, "Not found"));
};

// Turns every error into { error: string } with the right status. Registered last.
// Express 5 also forwards errors thrown inside async route handlers here, so no wrapper is needed.
export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  // If a response is already half-sent we can't send JSON any more; let Express close the connection.
  if (res.headersSent) {
    next(err);
    return;
  }

  // Invalid input (schema.parse failed) → 400 with a readable message.
  if (err instanceof ZodError) {
    res.status(400).json({ error: formatZodError(err) });
    return;
  }

  // Expected errors thrown on purpose → their own status and message.
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }

  // Errors from express.json(): malformed JSON (400), body too large (413).
  // They're marked `expose: true`, meaning the message is safe for the client.
  if (isExposedClientError(err)) {
    const message = err.type === "entity.parse.failed" ? "Malformed JSON body" : err.message;
    res.status(err.status).json({ error: message });
    return;
  }

  // Anything else is a bug: full details in the server log, generic message to the client.
  // The request body is deliberately not logged, because it may contain a password.
  console.error(`[error] ${req.method} ${req.originalUrl}`, err);
  res.status(500).json({ error: "Internal server error" });
};

// "email: Invalid email address; password: Password must be at least 8 characters"
function formatZodError(err: ZodError): string {
  return err.issues
    .map((issue) => (issue.path.length ? `${issue.path.map(String).join(".")}: ${issue.message}` : issue.message))
    .join("; ");
}

function isExposedClientError(err: unknown): err is { status: number; message: string; type?: string } {
  if (typeof err !== "object" || err === null) return false;
  const e = err as { status?: unknown; expose?: unknown };
  return e.expose === true && typeof e.status === "number" && e.status >= 400 && e.status < 500;
}
