import type { Category } from "../defaults.js";
import { blockLayout, type CalendarDay, defaultStartDate, type IsoDate, type Layout, weekdayName } from "../domain/calendar.js";
import { guessCategory } from "../domain/categorise.js";
import { parseProgram, type ParsedProgram } from "../domain/parseProgram.js";

// What the import preview shows: the parsed block, plus one category per distinct exercise.
// Pure, so it's tested without Google or the database.

export type PreviewExercise = {
  name: string;
  category: Category | null; // null: a competition lift that doesn't say which; imported as an accessory to check (#97)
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

// The parsed block as calendar days (#73): training and rest days, in their places, with what's logged.
// Ids are made up here: they only need to be unique within the block.
function calendarDays(program: ParsedProgram): CalendarDay[] {
  let id = 0;
  return program.weeks.flatMap((w) => [
    ...w.days.map((d) => {
      const sets = d.exercises.flatMap((e) => e.sets);
      return { id: ++id, week: w.week, position: d.position, name: d.name, rest: false, totalSets: sets.length, incompleteSets: sets.filter((s) => !s.done).length };
    }),
    ...w.restDays.map((r) => ({ id: ++id, week: w.week, position: r.position, name: r.name, rest: true, totalSets: 0, incompleteSets: 0 })),
  ]);
}

export type BlockCalendar = { layout: Layout; startWeekday: string | null; startsOn: IsoDate | null };

// When the block starts: the weekday Week 1 starts on, and the start date to suggest given the phone's date.
export function blockCalendar(program: ParsedProgram, today: IsoDate): BlockCalendar {
  const days = calendarDays(program);
  const layout = blockLayout(days);
  return {
    layout,
    startWeekday: layout.startWeekday === null ? null : weekdayName(layout.startWeekday),
    startsOn: defaultStartDate(days, layout, today),
  };
}
