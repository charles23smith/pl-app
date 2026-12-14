import type { Category } from "../defaults.js";
import type { ProgramPreview } from "./preview.js";

// Which category each exercise is saved with, from the preview and the user's choices (#44).

export type CategoryChoices = Record<string, Category>; // exercise name (as in the preview) → category

export type ResolvedCategories =
  | { ok: true; byName: Map<string, Category>; keywordMisses: number; categoryCorrections: number }
  | { ok: false; status: 400 | 409; message: string };

// The final category of every exercise: the user's choice, else the preview's (saved or guessed).
// Pure, so it's unit tested.
export function resolveCategories(preview: ProgramPreview, choices: CategoryChoices): ResolvedCategories {
  const known = new Map(preview.exercises.map((e) => [e.name.toLowerCase(), e]));
  // The choices were made on a preview. If they name an exercise the sheet no longer has, the sheet
  // changed in between: saving would quietly use a program the user never saw.
  const unknown = Object.keys(choices).find((name) => !known.has(name.toLowerCase()));
  if (unknown) return { ok: false, status: 409, message: "The sheet changed since the preview. Preview it again." };

  const chosenByName = new Map(Object.entries(choices).map(([name, c]) => [name.toLowerCase(), c]));
  const byName = new Map<string, Category>();
  let keywordMisses = 0;
  let categoryCorrections = 0;
  for (const e of preview.exercises) {
    const chosen = chosenByName.get(e.name.toLowerCase()) ?? e.category;
    if (!chosen) return { ok: false, status: 400, message: `Choose a category for "${e.name}".` };
    byName.set(e.name.toLowerCase(), chosen);
    if (e.saved) continue; // only the categoriser's own guesses are scored
    if (e.matched === null && e.category !== null) keywordMisses++;
    if (e.category !== null && chosen !== e.category) categoryCorrections++;
  }
  return { ok: true, byName, keywordMisses, categoryCorrections };
}
