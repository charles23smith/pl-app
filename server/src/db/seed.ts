// Fills the local database with realistic test data. Run with: npm run seed
// It WIPES every table first, so running it twice gives the same result (no duplicates).
import "dotenv/config";
import { hashPassword } from "../auth/password.js";
import { sql } from "drizzle-orm";
import { type Category, DEFAULT_INCREMENTS } from "../defaults.js";
import { db, pool } from "./index.js";
import { dayExercises, exercises, programDays, programs, progression, sets, users } from "./schema.js";

// Dev-only login. Not a secret: this user only ever exists in a local database.
const TEST_EMAIL = "test@example.com";
const TEST_PASSWORD = "password123";

const EXERCISES: { name: string; category: Category }[] = [
  { name: "Squat", category: "squat" },
  { name: "Bench Press", category: "bench" },
  { name: "Deadlift", category: "deadlift" },
  { name: "Close-Grip Bench", category: "bench" },
  { name: "Paused Deadlift", category: "deadlift" },
  { name: "Romanian Deadlift", category: "accessory" },
  { name: "Overhead Press", category: "accessory" },
  { name: "Barbell Row", category: "accessory" },
  { name: "Lat Pulldown", category: "accessory" },
  { name: "Leg Curl", category: "accessory" },
];

// A prescribed set: target reps plus an RPE or a % of max. `logged` = what was actually lifted.
type PlannedSet = {
  reps: number;
  rpe?: number;
  pct?: number;
  logged?: { weight: number; reps: number; rpe: number };
};
type PlannedDay = { name: string; exercises: { name: string; sets: PlannedSet[] }[] };

const times = (n: number, set: PlannedSet): PlannedSet[] => Array.from({ length: n }, () => set);

// One week, 4 training days. Day 1 is already logged, so "Today" is Day 2
// and recent weights have data. Squat, bench and deadlift each appear on two days.
const WEEK_1: PlannedDay[] = [
  {
    name: "Squat & Bench",
    exercises: [
      {
        name: "Squat",
        sets: [
          { reps: 5, rpe: 7, logged: { weight: 137.5, reps: 5, rpe: 6.5 } },
          { reps: 5, rpe: 7, logged: { weight: 142.5, reps: 5, rpe: 7 } },
          { reps: 5, rpe: 7, logged: { weight: 142.5, reps: 5, rpe: 7.5 } },
          { reps: 5, rpe: 7, logged: { weight: 142.5, reps: 5, rpe: 8 } },
        ],
      },
      {
        name: "Bench Press",
        sets: [
          { reps: 6, rpe: 7, logged: { weight: 97.5, reps: 6, rpe: 7 } },
          { reps: 6, rpe: 7, logged: { weight: 102.5, reps: 6, rpe: 7.5 } },
          { reps: 6, rpe: 7, logged: { weight: 102.5, reps: 6, rpe: 8 } },
        ],
      },
      { name: "Lat Pulldown", sets: times(3, { reps: 10, rpe: 8, logged: { weight: 62.5, reps: 10, rpe: 8 } }) },
    ],
  },
  {
    name: "Deadlift & Press",
    exercises: [
      { name: "Deadlift", sets: times(3, { reps: 4, rpe: 7.5 }) },
      { name: "Overhead Press", sets: times(3, { reps: 8, rpe: 7.5 }) },
      { name: "Barbell Row", sets: times(3, { reps: 8, rpe: 8 }) },
    ],
  },
  {
    name: "Bench Volume",
    exercises: [
      { name: "Bench Press", sets: times(5, { reps: 5, pct: 75 }) },
      { name: "Close-Grip Bench", sets: times(3, { reps: 8, rpe: 7 }) },
      { name: "Romanian Deadlift", sets: times(3, { reps: 10, rpe: 7 }) },
    ],
  },
  {
    name: "Squat & Deadlift Volume",
    exercises: [
      { name: "Squat", sets: times(3, { reps: 8, pct: 70 }) },
      { name: "Paused Deadlift", sets: times(3, { reps: 3, rpe: 7 }) },
      { name: "Leg Curl", sets: times(3, { reps: 12, rpe: 8 }) },
    ],
  },
];

async function seed() {
  // Safety net: this script deletes everything, so never let it near a production database.
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to seed: NODE_ENV is production.");
  }

  const passwordHash = await hashPassword(TEST_PASSWORD); // same hashing as real registration
  const loggedAt = new Date(Date.now() - 24 * 60 * 60 * 1000); // Day 1 was trained yesterday

  // One transaction: if anything fails, the wipe is undone too and the old data stays.
  await db.transaction(async (tx) => {
    // Wipe all tables (CASCADE follows the foreign keys) and reset ids, so the test user is always id 1.
    await tx.execute(sql`truncate table ${users} restart identity cascade`);

    const [user] = await tx.insert(users).values({ email: TEST_EMAIL, passwordHash }).returning({ id: users.id });

    await tx.insert(progression).values(
      Object.entries(DEFAULT_INCREMENTS).map(([category, increment]) => ({
        userId: user.id,
        category: category as Category,
        increment,
      })),
    );

    const exerciseRows = await tx
      .insert(exercises)
      .values(EXERCISES.map((e) => ({ ...e, userId: user.id })))
      .returning({ id: exercises.id, name: exercises.name });
    const exerciseId = (name: string) => {
      const row = exerciseRows.find((r) => r.name === name);
      if (!row) throw new Error(`Seed data uses unknown exercise "${name}"`);
      return row.id;
    };

    const [program] = await tx
      .insert(programs)
      .values({ userId: user.id, name: "Block 1" })
      .returning({ id: programs.id });

    for (const [dayIndex, day] of WEEK_1.entries()) {
      const [dayRow] = await tx
        .insert(programDays)
        .values({ programId: program.id, week: 1, day: dayIndex + 1, position: dayIndex + 1, name: day.name })
        .returning({ id: programDays.id });

      for (const [exIndex, ex] of day.exercises.entries()) {
        const [dayExercise] = await tx
          .insert(dayExercises)
          .values({ dayId: dayRow.id, exerciseId: exerciseId(ex.name), position: exIndex + 1 })
          .returning({ id: dayExercises.id });

        await tx.insert(sets).values(
          ex.sets.map((s, setIndex) => ({
            dayExerciseId: dayExercise.id,
            setNo: setIndex + 1,
            targetReps: s.reps,
            targetRpe: s.rpe ?? null,
            targetPct: s.pct ?? null,
            weight: s.logged?.weight ?? null,
            reps: s.logged?.reps ?? null,
            rpe: s.logged?.rpe ?? null,
            completedAt: s.logged ? loggedAt : null,
          })),
        );
      }
    }
  });

  const [counts] = await db.execute<{ users: number; days: number; exercises: number; sets: number; logged: number }>(sql`
    select (select count(*) from users)::int as users,
           (select count(*) from program_days)::int as days,
           (select count(*) from exercises)::int as exercises,
           (select count(*) from sets)::int as sets,
           (select count(*) from sets where completed_at is not null)::int as logged
  `).then((r) => r.rows);

  console.log("Seeded:", counts);
  console.log(`Log in with ${TEST_EMAIL} / ${TEST_PASSWORD}`);
}

seed()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exitCode = 1;
  })
  .finally(() => pool.end()); // close the connection pool so the script can exit
