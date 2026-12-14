import { sets } from "../db/schema.js";

// One definition of what a set looks like in API responses,
// shared by GET /days/today and PATCH /sets/:id so they can't drift apart.

export const setColumns = {
  id: sets.id,
  setNo: sets.setNo,
  targetReps: sets.targetReps,
  targetRpe: sets.targetRpe,
  targetPct: sets.targetPct,
  weight: sets.weight,
  reps: sets.reps,
  rpe: sets.rpe,
  completedAt: sets.completedAt,
};

export type SetRow = Pick<
  typeof sets.$inferSelect,
  "id" | "setNo" | "targetReps" | "targetRpe" | "targetPct" | "weight" | "reps" | "rpe" | "completedAt"
>;

// The client only needs to know whether a set is done, not when.
export function toSetResponse({ completedAt, ...set }: SetRow) {
  return { ...set, completed: completedAt !== null };
}
