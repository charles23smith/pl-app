import type { Category } from "../defaults.js";
import { guessCategory } from "../domain/categorise.js";
import { parseProgram, type ParsedProgram } from "../domain/parseProgram.js";

// What the import preview shows: the parsed block, plus one category per distinct exercise.
// Pure, so it's tested without Google or the database.

export type PreviewExercise = {
  name: string;
  category: Category | null; // null: a competition lift that doesn't say which; the user must choose
  matched: string | null; // the keyword that decided it (null: none matched, or a saved category)
  saved: boolean; // the user already has this exercise: its saved category is kept
};

export type ProgramPreview = ParsedProgram & { exercises: PreviewExercise[] };

// savedCategories: the user's existing exercises, keyed by lowercased name.
export function buildPreview(values: string[][], savedCategories: Map<string, Category>): ProgramPreview {
  const program = parseProgram(values);

  const exercises = new Map<string, PreviewExercise>(); // keyed by lowercased name: one entry per exercise
  for (const week of program.weeks) {
    for (const day of week.days) {
      for (const { name } of day.exercises) {
        const key = name.toLowerCase();
        if (exercises.has(key)) continue;
        const saved = savedCategories.get(key);
        exercises.set(
          key,
          saved ? { name, category: saved, matched: null, saved: true } : { name, ...guessCategory(name), saved: false },
        );
      }
    }
  }
  return { ...program, exercises: [...exercises.values()] };
}
