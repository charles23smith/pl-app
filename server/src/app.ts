import cookieParser from "cookie-parser";
import express from "express";
import { errorHandler, notFound } from "./middleware/errorHandler.js";
import { requireAuth } from "./middleware/requireAuth.js";
import type { GoogleSignInConfig } from "./auth/google.js";
import { authRouter } from "./routes/auth.js";
import { googleAuthRouter } from "./routes/googleAuth.js";
import { dayExercisesRouter } from "./routes/dayExercises.js";
import { daysRouter } from "./routes/days.js";
import { exercisesRouter } from "./routes/exercises.js";
import { newWeeksRouter } from "./routes/newWeeks.js";
import { programsRouter } from "./routes/programs.js";
import { progressionRouter } from "./routes/progression.js";
import { setsRouter } from "./routes/sets.js";
import { sheetsRouter } from "./routes/sheets.js";
import { createSheetsApi, type SheetsApi } from "./sheets/sheetsApi.js";

type AppOptions = {
  // Google sign-in settings; null turns it off. Passed in rather than read here, so tests can use a
  // fake Google (no network, no real accounts).
  google?: GoogleSignInConfig | null;
  sheets?: SheetsApi; // the Google Sheets API; tests pass a fake
};

// Builds the Express app without starting it, so tests can use it directly.
export function createApp({ google = null, sheets = createSheetsApi() }: AppOptions = {}) {
  const app = express();

  app.use(express.json());
  app.use(cookieParser()); // fills req.cookies, so requireAuth can read the session cookie

  // ---- Public routes: the ONLY ones reachable without logging in ----
  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });
  app.use("/auth/google", googleAuthRouter(google)); // sign in with Google: starts and finishes the login
  app.use("/auth", authRouter); // /auth/me applies requireAuth itself

  // ---- Everything below requires a logged-in user (secure by default) ----
  // A new router added below is protected automatically; making one public
  // means deliberately moving it above this line.
  app.use(requireAuth);

  app.use("/days", daysRouter);
  app.use("/sets", setsRouter);
  app.use("/day-exercises", dayExercisesRouter({ google, sheets }));
  app.use("/exercises", exercisesRouter);
  app.use("/programs", newWeeksRouter(google, sheets)); // the coach's new weeks in a block's tab (#108)
  app.use("/programs", programsRouter);
  app.use("/progression", progressionRouter);
  app.use("/sheets", sheetsRouter(google, sheets));

  // Must stay last: Express runs middleware in the order it's registered.
  // (Unknown URLs get 401 when logged out, 404 when logged in, so route names aren't revealed.)
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
