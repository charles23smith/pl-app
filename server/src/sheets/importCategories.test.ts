import { describe, expect, it } from "vitest";
import { resolveCategories } from "./importCategories.js";
import type { ProgramPreview, PreviewExercise } from "./preview.js";

const preview = (exercises: PreviewExercise[]) => ({ weeks: [], skipped: [], problems: [], exercises }) as ProgramPreview;
const guessed = (name: string, category: PreviewExercise["category"], matched: string | null): PreviewExercise => ({ name, category, matched, saved: false });

const p = preview([
  guessed("Comp Deadlift", "deadlift", "deadlift"),
  guessed("TBar Row", "accessory", "row"),
  guessed("Farmer Walk", "accessory", null), // no keyword matched: a miss
  guessed("Comp Stance RDL", null, "comp"), // must be chosen
  { name: "Lat Pulldown", category: "squat", matched: null, saved: true },
]);

describe("resolveCategories", () => {
  it("uses the guesses, plus the user's choices", () => {
    const r = resolveCategories(p, { "Comp Stance RDL": "deadlift" });
    expect(r.ok && Object.fromEntries(r.byName)).toEqual({
      "comp deadlift": "deadlift",
      "tbar row": "accessory",
      "farmer walk": "accessory",
      "comp stance rdl": "deadlift",
      "lat pulldown": "squat",
    });
  });

  it("an exercise left without a category → 400 naming it", () => {
    expect(resolveCategories(p, {})).toEqual({ ok: false, status: 400, message: 'Choose a category for "Comp Stance RDL".' });
  });

  it("a choice for an exercise not in the sheet → 409: the sheet changed since the preview", () => {
    expect(resolveCategories(p, { "Comp Stance RDL": "deadlift", "Leg Press": "squat" })).toMatchObject({ ok: false, status: 409 });
  });

  it("names are matched in any case", () => {
    expect(resolveCategories(p, { "comp stance rdl": "squat" }).ok).toBe(true);
  });

  it("counts keyword misses and corrected guesses; saved exercises and forced choices don't count", () => {
    const r = resolveCategories(p, { "Comp Stance RDL": "deadlift", "TBar Row": "bench", "Lat Pulldown": "accessory" });
    expect(r).toMatchObject({ ok: true, keywordMisses: 1, categoryCorrections: 1 });
  });

  it("choosing the same category as the guess isn't a correction", () => {
    const r = resolveCategories(p, { "Comp Stance RDL": "squat", "TBar Row": "accessory" });
    expect(r).toMatchObject({ ok: true, categoryCorrections: 0 });
  });
});
