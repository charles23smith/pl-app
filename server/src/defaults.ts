import { categoryEnum } from "./db/schema.js";

export type Category = (typeof categoryEnum.enumValues)[number];

// Default weekly increment (kg) per category. Used by the seed script and at registration.
// Typed as Record<Category, number>, so TypeScript errors if a category is missing.
export const DEFAULT_INCREMENTS: Record<Category, number> = {
  bench: 2.5,
  squat: 5,
  deadlift: 5,
  accessory: 0,
};

// The progression rows every new account starts with (email/password or Google sign-up).
export function defaultProgressionRows(userId: number) {
  return Object.entries(DEFAULT_INCREMENTS).map(([category, increment]) => ({
    userId,
    category: category as Category,
    increment,
  }));
}
