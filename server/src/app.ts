import cookieParser from "cookie-parser";
import express from "express";
import { errorHandler, notFound } from "./middleware/errorHandler.js";
import { authRouter } from "./routes/auth.js";

// Builds the Express app without starting it, so tests can use it directly.
export function createApp() {
  const app = express();

  app.use(express.json());
  app.use(cookieParser()); // fills req.cookies, so requireAuth can read the session cookie

  // Public routes
  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });
  app.use("/auth", authRouter); // /auth/me uses requireAuth itself

  // Protected routes (e.g. /days/today) will go here, each behind requireAuth.

  // Must stay last: Express runs middleware in the order it's registered.
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
