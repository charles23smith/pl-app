import type { Category } from "../defaults.js";

// Guesses an exercise's category from its name, so an imported program doesn't need every exercise
// tagged by hand. Only a guess: the import preview (#44) shows it and the athlete can change it,
// and an exercise that already exists keeps its saved category.
//
// How a name is read:
//   1. Normalise: lowercase, drop notes in brackets, punctuation → spaces
//      "Tempo Deadlift (0:0:3, soft touch)" → "tempo deadlift"
//   2. A competition lift ("Competition …", "Comp …") is ALWAYS squat, bench or deadlift, never an
//      accessory: accessory keywords are skipped, and "press" / "pull" count as bench / deadlift.
//      If even then no lift is named, the category is null: "a main lift, but which?". The import
//      preview makes the athlete pick one of the three.
//   3. Otherwise accessory keywords first: they're more specific and must win
//      ("Stiff Leg Deadlift", "Belt Squat", "Incline Bench" are accessories despite the lift name)
//   4. Then the main lifts, including their variations and abbreviations
//   5. Nothing matched → accessory: the safe default, since it gets no main-lift weekly increment
//
// Every keyword list is here, in one place, so a miss on a real sheet is a one-line fix.

// Order matters only between the groups (accessory before main lifts), not within a list.
const ACCESSORY = [
  // machines and variations that load differently from the competition lift
  "machine", "smith", "pendulum", "belt squat", "hack", "leg press", "sissy",
  "front squat", "split squat", "bulgarian", "goblet", "zercher", "lunge", "step up",
  // hinge accessories
  "stiff leg", "sldl", "romanian", "rdl", "good morning", "trap bar", "hex bar", "hip thrust", "glute",
  "back extension",
  "hyperextension", "reverse hyper", "nordic", "kettlebell", "kb", "swing",
  // pressing accessories
  "incline", "decline", "overhead", "ohp", "military", "shoulder press", "jm press", "dip",
  "dumbbell", "db", "fly", "flye", "pec dec", "pec deck", "skull crusher", "tricep", "triceps",
  "pushdown", "push down",
  // pulling and everything else
  "row", "pulldown", "pull down", "pull up", "pullup", "chin up", "chinup", "lat", "face pull",
  "shrug", "curl", "bicep", "biceps", "extension", "raise", "lateral", "rear delt", "abductor",
  "adductor", "calf", "cable", "landmine", "carry", "plank", "crunch", "ab wheel",
];

const MAIN_LIFTS: [Category, string[]][] = [
  // "pin press", "floor press": bench variations. "pin" alone isn't (there are pin squats).
  ["bench", ["bench", "bp", "cgbp", "spoto", "larsen", "pin press", "floor press", "board press"]],
  ["deadlift", ["deadlift", "dl", "sumo", "conventional", "block pull", "rack pull", "deficit pull"]],
  ["squat", ["squat", "sq"]],
];

// Words that mark a competition lift. Whole words, so "compound" or "compression" don't count.
const COMPETITION = ["competition", "comp"];

// Only inside a competition lift: there, "press" can only be the bench and "pull" only the deadlift.
// (Outside one, a plain "Press" is usually an overhead or machine press.)
const COMPETITION_ONLY: [Category, string[]][] = [
  ["bench", ["press"]],
  ["deadlift", ["pull"]],
];

export type CategoryGuess = {
  // null only for a competition lift whose name doesn't say which lift it is ("Comp Stance RDL"):
  // it must be squat, bench or deadlift, and guessing between them would be worse than asking.
  category: Category | null;
  // The keyword that decided it, or null when nothing matched (the accessory default). Lets the import
  // preview say why, and shows how often the keywords miss on real sheets (the embedding stretch goal).
  matched: string | null;
};

export function categorise(name: string): Category | null {
  return guessCategory(name).category;
}

export function guessCategory(name: string): CategoryGuess {
  const text = normalise(name);
  const competition = COMPETITION.find((keyword) => hasPhrase(text, keyword));

  if (competition) {
    // Never an accessory: look only for which of the three lifts it is.
    const lift = findLift(text, [...MAIN_LIFTS, ...COMPETITION_ONLY]);
    return lift ?? { category: null, matched: competition };
  }

  const accessory = ACCESSORY.find((keyword) => hasPhrase(text, keyword));
  if (accessory) return { category: "accessory", matched: accessory };

  return findLift(text, MAIN_LIFTS) ?? { category: "accessory", matched: null };
}

function findLift(text: string, lists: [Category, string[]][]): CategoryGuess | null {
  for (const [category, keywords] of lists) {
    const keyword = keywords.find((k) => hasPhrase(text, k));
    if (keyword) return { category, matched: keyword };
  }
  return null;
}

// "Comp. Squat", "comp squat" and "SQUAT  " all become "comp squat" / "squat".
// Text in brackets is a note, not part of the name: "Belt Squat (Make it squatty)" → "belt squat".
// An unclosed bracket (a cell cut short) drops everything after it.
export function normalise(name: string): string {
  return name
    .toLowerCase()
    .replace(/\([^)]*\)?|\[[^\]]*\]?/g, " ")
    .replace(/t-bar|tbar/g, "t bar") // so "TBar Row" / "T-Bar Row" still read as "row"
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

// Whole-word match, so "dl" doesn't fire inside "handle" and "lat" not inside "lateral"…
// …but a plural still counts: "Wedge Deadlifts", "Hamstring Curls", "Leg Extensions".
function hasPhrase(text: string, phrase: string): boolean {
  return new RegExp(`(?:^| )${phrase}(?:s|es)?(?= |$)`).test(text);
}
