import { z } from "zod";
import { categoryEnum } from "./db/schema.js";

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

// Notes on one exercise for the day. Trimmed; empty means "no notes" (null), so clearing works.
// Same 2000-character cap as the database check.
export const patchDayExerciseBody = z.strictObject({
  notes: z
    .string({ error: "notes must be text or null" })
    .trim()
    .max(2000, "Notes must be at most 2000 characters")
    .transform((s) => s || null)
    .nullable(),
});
