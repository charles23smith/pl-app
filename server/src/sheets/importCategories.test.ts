import { describe, expect, it } from "vitest";
import { resolveCategories } from "./importCategories.js";
import type { ProgramPreview, PreviewExercise } from "./preview.js";

const preview = (exercises: PreviewExercise[]) => ({ layout: "side-by-side", weeks: [], skipped: [], problems: [], exercises }) as ProgramPreview;
const guessed = (name: string, category: PreviewExercise["category"], matched: string | null): PreviewExercise => ({ name, category, matched, saved: false });

const p = preview([
  guessed("Comp Deadlift", "deadlift", "deadlift"),
  guessed("TBar Row", "accessory", "row"),
  guessed("Farmer Walk", "accessory", null), // no keyword matched: a miss
  guessed("Comp Stance RDL", null, "comp"), // competition, but which lift? No guess
  { name: "Lat Pulldown", category: "squat", matched: null, saved: true }, // the user's own category wins
]);

describe("resolveCategories (#97: no choosing at import)", () => {
  it("uses each exercise's saved category, else the guess", () => {
    expect(Object.fromEntries(resolveCategories(p).byName)).toEqual({
      "comp deadlift": "deadlift",
      "tbar row": "accessory",
      "farmer walk": "accessory",
      "comp stance rdl": "accessory",
      "lat pulldown": "squat",
    });
  });

  it("a name with no guess becomes an accessory, flagged to check; nothing else is flagged", () => {
    expect([...resolveCategories(p).unsure]).toEqual(["comp stance rdl"]);
  });

  it("counts keyword misses on new exercises only", () => {
    expect(resolveCategories(p).keywordMisses).toBe(1);
    expect(resolveCategories(preview([{ name: "Farmer Walk", category: "accessory", matched: null, saved: true }])).keywordMisses).toBe(0);
  });
});
