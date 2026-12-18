import type { Category } from "../defaults.js";
import type { ProgramPreview } from "./preview.js";

// Which category each exercise is saved with (#44). No step asks for them (#97): an exercise keeps the
// category it already has, a new one gets the keyword guess, and a category is changed later from the
// exercise itself (PATCH /exercises/:id).
//
// A name that says "competition" but not which lift ("Comp Variation") has no guess. It's saved as an
// accessory, the safe default (no increments, no backdowns worked out from it), flagged so the app asks
// to check it.

export type ResolvedCategories = {
  byName: Map<string, Category>; // lowercased exercise name → category
  unsure: Set<string>; // lowercased names saved as an accessory for want of a guess
  keywordMisses: number; // new exercises no keyword matched: how often the guesser falls back
};

// Pure, so it's unit tested.
export function resolveCategories(preview: ProgramPreview): ResolvedCategories {
  const byName = new Map<string, Category>();
  const unsure = new Set<string>();
  let keywordMisses = 0;
  for (const e of preview.exercises) {
    const key = e.name.toLowerCase();
    byName.set(key, e.category ?? "accessory");
    if (e.category === null) unsure.add(key);
    if (!e.saved && e.matched === null && e.category !== null) keywordMisses++; // only the guesser's own work
  }
  return { byName, unsure, keywordMisses };
}
