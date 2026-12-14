import { categoryEnum } from "./db/schema.js";

export type Category = (typeof categoryEnum.enumValues)[number];

// Default weekly increment (lb) per category. Used by the seed script and, later, at registration.
// Typed as Record<Category, number>, so TypeScript errors if a category is missing.
export const DEFAULT_INCREMENTS: Record<Category, number> = {
  bench: 5,
  squat: 10,
  deadlift: 10,
  accessory: 0,
};
