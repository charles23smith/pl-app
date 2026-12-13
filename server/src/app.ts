import express from "express";
import { errorHandler, notFound } from "./middleware/errorHandler.js";

// Builds the Express app without starting it, so tests can use it directly.
export function createApp() {
  const app = express();

  app.use(express.json());

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  // Must stay last: Express runs middleware in the order it's registered.
  app.use(notFound);
  app.use(errorHandler);

  return app;
}
