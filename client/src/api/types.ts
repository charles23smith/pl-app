// Shapes of API responses (mirrors SPEC.md §5 and server/src/routes/*).

export type Category = 'bench' | 'squat' | 'deadlift' | 'accessory';

export type WorkoutSet = {
  id: number;
  setNo: number;
  prescription: string | null; // as written in the coach's sheet, e.g. "1x1@+10-15kg of top"
  targetReps: number | null;
  targetRepsMax: number | null; // a rep range: targetReps–targetRepsMax
  targetRpe: number | null;
  targetRpeMax: number | null;
  targetPct: number | null;
  targetWeight: number | null; // the coach's weight in kg, when the sheet gives one ("110kg", #64)
  weight: number | null;
  weightText: string | null; // an accessory's weight written as text, "stack 12" (#84); weight is null then
  reps: number | null;
  rpe: number | null;
  rpeMax: number | null; // a range logged as one, "7-8": rpe 7, rpeMax 8 (#63)
  completed: boolean;
};

export type DayExercise = {
  dayExerciseId: number;
  exerciseId: number;
  name: string;
  category: Category;
  categoryUnsure: boolean; // imported as an accessory for want of a guess: "Check category" until chosen (#97)
  position: number;
  coachNote: string | null; // from the sheet: "Belt Squat (Make it squatty)"
  notes: string | null; // the athlete's own notes, editable
  loggedText: string | null; // logged text from the sheet that wasn't numbers
  sets: WorkoutSet[];
  sheet: SheetState | null; // null: not from a sheet (or imported before rows were written back)
  backdown: Backdown | null; // a row prescribed as a % off a top set ("2x6@-12%", #66); null otherwise
  // The same row last week, per set as logged (#109); a set not done is null. null: nothing to show (week 1, a
  // row new this week, nothing done on it last week).
  lastWeek: (LastWeekSet | null)[] | null;
};

export type LastWeekSet = { weight: number | null; weightText: string | null; reps: number | null; rpe: number | null; rpeMax: number | null };

// A backdown row's % and its top set (#66). The weights are worked out on the phone (today/backdown.ts).
export type Backdown = {
  pctLow: number; // "-12-14%" → 12 and 14; "-12%" → 12 and 12
  pctHigh: number;
  topRowId: number | null; // an earlier row of the day; null: none chosen and none could be guessed
  topSetNo: number | null; // one of its sets; null: its heaviest
  guessed: boolean; // true until the athlete picks one
};

// Is this row in the coach's sheet (#56)? Every save writes it; this says whether that worked.
export type SheetState = {
  pending: boolean; // the sheet is behind the app
  message?: string | null; // why, after a save or "Write to sheet"
  writing?: boolean; // a write is on its way (client only)
};

export type Day = {
  id: number;
  week: number;
  day: number | null; // training day number; null on a rest day
  rest: boolean; // a rest day in the coach's sheet (#65): no exercises
  name: string;
  note: string | null; // the coach's note on the day
  exercises: DayExercise[];
  date: string | null; // "2026-12-16" (#73); null without a start date, or a day that can't be dated
  place: { week: number; day: number } | null; // counted from the start date (Week 1 · Day 1); null before it or undated
  dayOfWeek: number; // the day's place in the sheet's week, rest days included
  program: BlockCalendar;
  previousDayId: number | null; // null on the program's first day
  nextDayId: number | null; // null on its last day
  todayId: number | null; // the day Today opens on; null once every set is done
  todayStatus: TodayStatus; // how todayId was picked (#72)
  missed: { id: number; date: string }[]; // training sessions earlier this week not fully logged (#72)
};

// How Today was picked (#72). With a start date: "date" (the day dated today), "before" (the block hasn't
// started: Week 1 · Day 1), "finished" (past the last day), "gap" (nothing in the sheet today: the next day),
// "undated" (today's days can't be dated: the first session not yet logged). "progress": no start date, so
// the first session not yet logged, as before #72.
export type TodayStatus = 'date' | 'before' | 'finished' | 'gap' | 'undated' | 'progress';

// When the day's block starts (#73).
export type BlockCalendar = {
  id: number;
  startsOn: string | null; // the date of Week 1's first day; null: not set yet
  startWeekday: string | null; // "Wednesday"; null: the block's days don't name weekdays, so no dates
  suggestedStartsOn: string | null; // offered when startsOn is null
  fromSheet: boolean; // imported from a sheet: its tab can be checked for the coach's new weeks (#108)
  weeks: number; // how many weeks the block has
};
