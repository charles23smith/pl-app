import { eq } from "drizzle-orm";
import { Router } from "express";
import { db } from "../db/index.js";
import { categoryEnum, progression } from "../db/schema.js";
import { DEFAULT_INCREMENTS } from "../defaults.js";
import { currentUser } from "../middleware/requireAuth.js";
import { categoryParam, progressionBody } from "../schemas.js";

// Mounted after requireAuth in app.ts.
export const progressionRouter = Router();

// GET /progression → 200 [{ category, increment }], always all 4 categories in a fixed order.
progressionRouter.get("/", async (req, res) => {
  const user = currentUser(req);
  const rows = await db
    .select({ category: progression.category, increment: progression.increment })
    .from(progression)
    .where(eq(progression.userId, user.id));

  // Registration creates all 4 rows, but fall back to the default for any missing one,
  // so the Settings screen always has every category to show.
  const saved = new Map(rows.map((r) => [r.category, r.increment]));
  res.json(
    categoryEnum.enumValues.map((category) => ({
      category,
      increment: saved.get(category) ?? DEFAULT_INCREMENTS[category],
    })),
  );
});

// PUT /progression/:category  body { increment } → 200 { category, increment }
//   400 → unknown category, or increment not 0–100 in steps of 0.5
progressionRouter.put("/:category", async (req, res) => {
  const user = currentUser(req);
  const { category } = categoryParam.parse(req.params);
  const { increment } = progressionBody.parse(req.body);

  // Upsert: update the row if it exists, create it if not, in one statement (no race between check and write).
  // PUT is idempotent: sending the same value twice leaves the same result.
  const [saved] = await db
    .insert(progression)
    .values({ userId: user.id, category, increment })
    .onConflictDoUpdate({ target: [progression.userId, progression.category], set: { increment } })
    .returning({ category: progression.category, increment: progression.increment });

  res.json(saved);
});
