import { z } from "zod";
import { isIsoDate } from "./domain/calendar.js";
import { categoryEnum } from "./db/schema.js";
import { WEIGHT_TEXT_MAX } from "./domain/weightText.js";

// Request validation rules (SPEC.md §7). Use inside a route: `const body = registerBody.parse(req.body)`.
// A failed parse throws a ZodError, which the error middleware turns into a 400.
// strictObject rejects unknown keys, so extra fields like { "isAdmin": true } are a 400 too.

// ---- Params ----

export const idParam = z.object({
  id: z.coerce.number({ error: "id must be a number" }).int("id must be a whole number").positive("id must be positive"),
});

// Reuses the database enum, so the allowed categories are defined in one place.
export const category = z.enum(categoryEnum.enumValues, {
  error: `category must be one of: ${categoryEnum.enumValues.join(", ")}`,
});

export const categoryParam = z.object({ category });

// ---- Auth ----

// Trim + lowercase first, then check the format, so " Me@Example.com " is accepted as "me@example.com".
const email = z
  .string({ error: "email is required" })
  .trim()
  .toLowerCase()
  .max(254, "Email must be at most 254 characters")
  .pipe(z.email("Invalid email address"));

export const registerBody = z.strictObject({
  email,
  password: z
    .string({ error: "password is required" })
    .min(8, "Password must be at least 8 characters")
    // bcrypt silently ignores everything after 72 bytes, so longer passwords would be misleading.
    .refine((p) => Buffer.byteLength(p, "utf8") <= 72, "Password must be at most 72 bytes"),
});

// Login doesn't re-apply the password rules: if they change later, existing users can still log in.
export const loginBody = z.strictObject({
  email,
  password: z.string({ error: "password is required" }).min(1, "password is required"),
});

// ---- Sets ----

const weight = z
  .number({ error: "weight must be a number" })
  .min(0, "weight must be between 0 and 2000")
  .max(2000, "weight must be between 0 and 2000")
  .multipleOf(0.5, "weight must be in steps of 0.5");
// An accessory's weight as text (#84), kept as typed (trimmed). Same limits as the database.
const weightText = z
  .string({ error: "weightText must be text or null" })
  .trim()
  .min(1, `Weight text must be 1–${WEIGHT_TEXT_MAX} characters`)
  .max(WEIGHT_TEXT_MAX, `Weight text must be 1–${WEIGHT_TEXT_MAX} characters`)
  .refine((t) => !t.includes("/"), "Weight text can't contain “/”: give each set its own weight instead");
const reps = z
  .int({ error: "reps must be a whole number" })
  .min(0, "reps must be between 0 and 100")
  .max(100, "reps must be between 0 and 100");
const rpe = z
  .number({ error: "rpe must be a number" })
  .min(1, "rpe must be between 1 and 10")
  .max(10, "rpe must be between 1 and 10")
  .multipleOf(0.5, "rpe must be in steps of 0.5");

export const patchSetBody = z
  .strictObject({
    weight: weight.nullable().optional(),
    reps: reps.nullable().optional(),
    rpe: rpe.nullable().optional(),
    completed: z.boolean().optional(),
  })
  .refine((body) => Object.keys(body).length > 0, "Provide at least one of: weight, reps, rpe, completed");

// ---- Progression ----

export const progressionBody = z.strictObject({
  increment: z
    .number({ error: "increment must be a number" })
    .min(0, "increment must be between 0 and 100")
    .max(100, "increment must be between 0 and 100")
    .multipleOf(0.5, "increment must be in steps of 0.5"),
});

// Types for route handlers, inferred from the schemas (no duplicate type definitions).
export type RegisterBody = z.infer<typeof registerBody>;
export type PatchSet = z.infer<typeof patchSetBody>;

// ---- Day exercises ----

// Saving one row of the day (one sheet row, #55): its sets and/or its notes, at least one of the two.
// notes: trimmed; empty means "no notes" (null), so clearing works. Same 2000-character cap as the database.
// sets: every set given is replaced with these values (a row is logged as a whole, like the sheet's cells).
export const patchDayExerciseBody = z
  .strictObject({
    notes: z
      .string({ error: "notes must be text or null" })
      .trim()
      .max(2000, "Notes must be at most 2000 characters")
      .transform((s) => s || null)
      .nullable()
      .optional(),
    sets: z
      .array(
        z
          .strictObject({
            id: z.int({ error: "set id must be a whole number" }).positive("set id must be positive"),
            weight: weight.nullable(),
            // An accessory's weight as text (#84), instead of a number. Left out or null: none.
            weightText: weightText.nullable().optional(),
            reps: reps.nullable(),
            rpe: rpe.nullable(),
            // The top of an RPE range ("7-8": rpe 7, rpeMax 8, #63). Left out or null: a single RPE.
            rpeMax: rpe.nullable().optional(),
            completed: z.boolean({ error: "completed must be true or false" }),
          })
          .refine((s) => s.rpeMax == null || (s.rpe !== null && s.rpeMax > s.rpe), "rpeMax must be above rpe")
          .refine((s) => s.weight === null || s.weightText == null, "A set has a weight or a weight text, not both"),
      )
      .min(1, "Give at least one set")
      .max(100, "At most 100 sets")
      .refine((list) => new Set(list.map((s) => s.id)).size === list.length, "Each set may appear only once")
      .optional(),
    // A %-backdown row's top set (#66): an earlier row of the same day, and one of its sets (null: the
    // heaviest). topRowId null clears the choice, back to the guess.
    topRowId: z.int({ error: "topRowId must be a whole number or null" }).positive("topRowId must be positive").nullable().optional(),
    topSetNo: z.int({ error: "topSetNo must be a whole number or null" }).min(1, "topSetNo starts at 1").nullable().optional(),
  })
  .refine((body) => body.topSetNo === undefined || body.topRowId !== undefined, "topSetNo goes with topRowId")
  .refine((body) => !(body.topRowId === null && body.topSetNo != null), "No top set number without a top row")
  .refine(
    (body) => body.notes !== undefined || body.sets !== undefined || body.topRowId !== undefined,
    "Provide notes, sets, a top set, or several",
  );

// A calendar date, "2026-12-15" (#73): the block's start date, or the date on the user's phone.
export const isoDate = z.string().refine(isIsoDate, "Dates look like 2026-12-15.");

// ?today=2026-12-15: the date on the user's phone, so the server's own time zone never decides "today".
export const todayQuery = z.object({ today: isoDate.optional() });
