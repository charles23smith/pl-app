import { sql } from "drizzle-orm";
import {
  check,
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
  },
  (t) => [index("programs_user_id_idx").on(t.userId)],
);

export const programDays = pgTable(
  "program_days",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    programId: integer("program_id")
      .notNull()
      .references(() => programs.id, { onDelete: "cascade" }),
    week: integer("week").notNull(),
    day: integer("day").notNull(),
    name: text("name").notNull(),
  },
  (t) => [
    unique("program_days_program_week_day_unique").on(t.programId, t.week, t.day),
    check("program_days_week_check", sql`${t.week} >= 1`),
    check("program_days_day_check", sql`${t.day} >= 1`),
  ],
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
  },
  (t) => [
    unique("day_exercises_day_position_unique").on(t.dayId, t.position),
    index("day_exercises_exercise_id_idx").on(t.exerciseId), // recent-weights lookup by exercise
    check("day_exercises_position_check", sql`${t.position} >= 1`),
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
    targetReps: integer("target_reps"),
    targetRpe: numeric("target_rpe", { precision: 3, scale: 1, mode: "number" }),
    targetPct: numeric("target_pct", { precision: 5, scale: 2, mode: "number" }),
    weight: numeric("weight", { precision: 6, scale: 2, mode: "number" }),
    reps: integer("reps"),
    rpe: numeric("rpe", { precision: 3, scale: 1, mode: "number" }),
    completedAt: timestamp("completed_at", { withTimezone: true }), // null = not done yet
    sheetCell: text("sheet_cell"), // e.g. "Week3!E12": where this set's result goes in the sheet
  },
  (t) => [
    unique("sets_day_exercise_set_no_unique").on(t.dayExerciseId, t.setNo),
    check("sets_set_no_check", sql`${t.setNo} >= 1`),
    check("sets_weight_check", sql`${t.weight} >= 0`),
    check("sets_reps_check", sql`${t.reps} >= 0`),
    check("sets_rpe_check", sql`${t.rpe} between 1 and 10`),
    check("sets_target_rpe_check", sql`${t.targetRpe} between 1 and 10`),
  ],
);
