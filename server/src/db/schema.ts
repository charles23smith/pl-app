import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  date,
  index,
  integer,
  numeric,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";

// Every foreign key uses ON DELETE CASCADE: deleting a parent row deletes the rows that depend on it.
// One exception: day_exercises.top_row_id (#66) is only a pointer, so it's SET NULL.
// Ownership chain: users → programs → program_days → day_exercises → sets.

// Postgres enum: the database itself rejects any other value.
export const categoryEnum = pgEnum("category", ["bench", "squat", "deadlift", "accessory"]);

export const users = pgTable(
  "users",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    email: text("email").notNull().unique(), // stored lowercased by the app
    passwordHash: text("password_hash"), // null for accounts that only sign in with Google
    // Google's permanent id for the account ("sub"). Emails can change; this can't.
    googleSub: text("google_sub").unique(),
    // Lets the server read the user's sheet without them signing in to Google again.
    // Encrypted with TOKEN_ENCRYPTION_KEY (AES-256-GCM): a database leak alone doesn't expose it.
    googleRefreshToken: text("google_refresh_token"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // Every account must have at least one way to sign in.
    check("users_sign_in_method_check", sql`${t.passwordHash} is not null or ${t.googleSub} is not null`),
  ],
);

// One row per login. The id is a SHA-256 hash of the cookie token, so a DB leak exposes no usable tokens.
export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("sessions_user_id_idx").on(t.userId)],
);

// Each user's own exercise list ("Squat", "Lat pulldown", ...).
export const exercises = pgTable(
  "exercises",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    category: categoryEnum("category").notNull(),
    // The category is a fallback, not a guess (#97): the name says "competition" but not which lift, so it was
    // imported as an accessory. The app asks to check it, until the category is chosen in the logging sheet.
    categoryUnsure: boolean("category_unsure").notNull().default(false),
    // null = use the category increment from `progression`
    incrementOverride: numeric("increment_override", { precision: 5, scale: 2, mode: "number" }),
  },
  (t) => [
    unique("exercises_user_id_name_unique").on(t.userId, t.name), // also serves lookups by user_id
    check("exercises_increment_override_check", sql`${t.incrementOverride} >= 0`),
  ],
);

// The weekly increment per category for each user. Composite PK = at most one row per category.
export const progression = pgTable(
  "progression",
  {
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    category: categoryEnum("category").notNull(),
    increment: numeric("increment", { precision: 5, scale: 2, mode: "number" }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.category] }),
    check("progression_increment_check", sql`${t.increment} >= 0`),
  ],
);

// One training block from the coach. A new block = a new program, so old blocks (and their logs) are kept.
// The current program is the user's most recently created one.
export const programs = pgTable(
  "programs",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    // Where an imported block came from (null for programs not imported from Sheets). The tab is kept
    // by its id, which survives the tab being renamed; the title is what it was called at import.
    spreadsheetId: text("spreadsheet_id"),
    sheetTabId: integer("sheet_tab_id"),
    sheetTabTitle: text("sheet_tab_title"),
    // How well the keyword categoriser did on this import: exercises no keyword matched, and guesses
    // the user changed. If these grow, the typo-tolerant fallback is worth building.
    keywordMisses: integer("keyword_misses"),
    categoryCorrections: integer("category_corrections"),
    // The date of Week 1's first day (#73); every other day's date follows from its weekday. Null: not set
    // yet (blocks imported before #73), or a block whose days don't name weekdays.
    startsOn: date("starts_on", { mode: "string" }),
    // Between sets when a row is written back to the sheet (#64): "225/245/245" in the side-by-side sheets,
    // "110, 112.5, 112.5" in the stacked ones, as their instructions ask.
    setSeparator: text("set_separator").notNull().default("/"),
  },
  (t) => [
    index("programs_user_id_idx").on(t.userId),
    check("programs_set_separator_check", sql`${t.setSeparator} in ('/', ', ')`),
  ],
);

export const programDays = pgTable(
  "program_days",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    programId: integer("program_id")
      .notNull()
      .references(() => programs.id, { onDelete: "cascade" }),
    week: integer("week").notNull(),
    // Training day number: "Day 2" is the same session every week (prefill matches on it). Null on a rest day.
    day: integer("day"),
    position: integer("position").notNull(), // the day's place in the week as the sheet lays it out, rest days included
    rest: boolean("rest").notNull().default(false), // "Sunday" + "Rest" in the sheet (#65): no exercises
    name: text("name").notNull(),
    note: text("note"), // the coach's note on the day heading, e.g. "*lmk if you'd rather…"
  },
  (t) => [
    unique("program_days_program_week_day_unique").on(t.programId, t.week, t.day), // rest days (null) don't clash
    unique("program_days_program_week_position_unique").on(t.programId, t.week, t.position),
    check("program_days_week_check", sql`${t.week} >= 1`),
    check("program_days_day_check", sql`${t.day} >= 1`),
    check("program_days_position_check", sql`${t.position} >= 1`),
    check("program_days_rest_day_check", sql`(${t.rest} and ${t.day} is null) or (not ${t.rest} and ${t.day} is not null)`),
  ],
);

// Each week's heading in the sheet (#108): "Week 4" in cell M1. Kept so new weeks added to the tab later can
// be told apart from weeks that moved: a week put in front shifts every heading, even when the weeks look
// alike. Blocks imported before #108 have none (then only the rows' cells are compared).
export const programWeeks = pgTable(
  "program_weeks",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    programId: integer("program_id")
      .notNull()
      .references(() => programs.id, { onDelete: "cascade" }),
    week: integer("week").notNull(),
    label: text("label").notNull(), // as written ("Week 4", "Deload"); a stacked week with none: "Week 2"
    cell: text("cell").notNull(), // "M1"
  },
  (t) => [unique("program_weeks_program_week_unique").on(t.programId, t.week), check("program_weeks_week_check", sql`${t.week} >= 1`)],
);

// Join table: links days and exercises (many-to-many) and stores each exercise's position in the day.
export const dayExercises = pgTable(
  "day_exercises",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    dayId: integer("day_id")
      .notNull()
      .references(() => programDays.id, { onDelete: "cascade" }),
    exerciseId: integer("exercise_id")
      .notNull()
      .references(() => exercises.id, { onDelete: "cascade" }),
    position: integer("position").notNull(), // not "order": that's a reserved SQL word
    coachNote: text("coach_note"), // the bracketed part of the name in the sheet: "Belt Squat (Make it squatty)"
    // The athlete's own notes on this exercise for the day ("wrist wraps helped"): the sheet's Notes
    // column on import, and editable in the app.
    notes: text("notes"),
    // Logged cells from the sheet that weren't numbers ("3 plates 25 10 5"), kept as written.
    loggedText: text("logged_text"),
    // A %-backdown row's top set, as the athlete chose it (#66): an earlier row of the same day, and one of
    // its sets (null: the heaviest). Null until chosen: the day response then guesses one.
    topRowId: integer("top_row_id").references((): AnyPgColumn => dayExercises.id, { onDelete: "set null" }),
    topSetNo: integer("top_set_no"),
  },
  (t) => [
    unique("day_exercises_day_position_unique").on(t.dayId, t.position),
    check("day_exercises_top_set_no_check", sql`${t.topSetNo} >= 1`),
    index("day_exercises_exercise_id_idx").on(t.exerciseId), // recent-weights lookup by exercise
    check("day_exercises_position_check", sql`${t.position} >= 1`),
    check("day_exercises_notes_length_check", sql`char_length(${t.notes}) <= 2000`),
  ],
);

// One row per set: the coach's target (target_*) and what was actually logged (weight, reps, rpe).
export const sets = pgTable(
  "sets",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    dayExerciseId: integer("day_exercise_id")
      .notNull()
      .references(() => dayExercises.id, { onDelete: "cascade" }),
    setNo: integer("set_no").notNull(),
    // The coach's prescription exactly as written ("1x1@+10-15kg of top"). The numbers below are what
    // could be read from it; the rest (a %, "go up") is only in this text.
    prescription: text("prescription"),
    targetReps: integer("target_reps"), // a rep range "8-10" is target_reps 8, target_reps_max 10
    targetRepsMax: integer("target_reps_max"),
    targetRpe: numeric("target_rpe", { precision: 3, scale: 1, mode: "number" }), // range: up to target_rpe_max
    targetRpeMax: numeric("target_rpe_max", { precision: 3, scale: 1, mode: "number" }),
    targetPct: numeric("target_pct", { precision: 5, scale: 2, mode: "number" }),
    // The coach's weight in kg, when the sheet gives one ("110kg" in a stacked tab, #64): the logging sheet
    // starts at it.
    targetWeight: numeric("target_weight", { precision: 6, scale: 2, mode: "number" }),
    weight: numeric("weight", { precision: 6, scale: 2, mode: "number" }),
    // An accessory's weight written as text (#84): "1 100 plate and 2 hundreds", "stack 12". Kept exactly as
    // typed and written to the sheet as is. A set has a weight or a weight text, never both. No "/": that
    // separates sets in the sheet's Weight cell.
    weightText: text("weight_text"),
    reps: integer("reps"),
    rpe: numeric("rpe", { precision: 3, scale: 1, mode: "number" }),
    // A range logged as one ("7-8", #63): rpe 7, rpe_max 8. null for a single RPE.
    rpeMax: numeric("rpe_max", { precision: 3, scale: 1, mode: "number" }),
    completedAt: timestamp("completed_at", { withTimezone: true }), // null = not done yet
    sheetCell: text("sheet_cell"), // e.g. "C14", in the program's tab: the Weight cell of this set's row
  },
  (t) => [
    unique("sets_day_exercise_set_no_unique").on(t.dayExerciseId, t.setNo),
    check("sets_set_no_check", sql`${t.setNo} >= 1`),
    check("sets_weight_check", sql`${t.weight} >= 0`),
    check("sets_target_weight_check", sql`${t.targetWeight} >= 0`),
    check(
      "sets_weight_text_check",
      sql`${t.weightText} is null or (char_length(${t.weightText}) between 1 and 60 and strpos(${t.weightText}, '/') = 0 and ${t.weight} is null)`,
    ),
    check("sets_reps_check", sql`${t.reps} >= 0`),
    check("sets_rpe_check", sql`${t.rpe} between 1 and 10`),
    check("sets_rpe_max_check", sql`${t.rpeMax} is null or (${t.rpe} is not null and ${t.rpeMax} > ${t.rpe} and ${t.rpeMax} <= 10)`),
    check("sets_target_rpe_check", sql`${t.targetRpe} between 1 and 10`),
    check("sets_target_rpe_max_check", sql`${t.targetRpeMax} between 1 and 10 and ${t.targetRpeMax} >= ${t.targetRpe}`),
    check("sets_target_reps_max_check", sql`${t.targetRepsMax} >= ${t.targetReps}`),
  ],
);

// Where an imported row lives in the coach's sheet (#56), so logging it writes back to the same cells.
// One per day_exercise that came from a sheet; none for programs not imported from Sheets.
// *_text is the cell's text as the app last knew it: what it held at import, or what the app last wrote.
// It's how a cell someone edited in the sheet is told apart from one that's safe to overwrite.
// *_written: the app wrote that cell, so it may clear it again ("Mark not done"); text it didn't write
// is never cleared.
export const sheetRows = pgTable("sheet_rows", {
  dayExerciseId: integer("day_exercise_id")
    .primaryKey()
    .references(() => dayExercises.id, { onDelete: "cascade" }),
  // Checked before every write: if these no longer match, the coach moved rows and nothing is written.
  nameCell: text("name_cell").notNull(),
  nameText: text("name_text").notNull(),
  prescribedCell: text("prescribed_cell").notNull(),
  prescribedText: text("prescribed_text").notNull(),
  // A stacked tab's second prescription cell, "Weight in KG" (#64): checked too. null in side-by-side tabs.
  loadCell: text("load_cell"),
  loadText: text("load_text"),
  // Written by the app.
  weightCell: text("weight_cell").notNull(),
  weightText: text("weight_text").notNull(),
  weightWritten: boolean("weight_written").notNull().default(false),
  rpeCell: text("rpe_cell").notNull(),
  rpeText: text("rpe_text").notNull(),
  rpeWritten: boolean("rpe_written").notNull().default(false),
  // null: the tab has no Notes column (#64), so notes stay in the app.
  notesCell: text("notes_cell"),
  notesText: text("notes_text"),
  notesWritten: boolean("notes_written").notNull().default(false),
});
