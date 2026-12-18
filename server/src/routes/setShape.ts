import { sets } from "../db/schema.js";

// One definition of what a set looks like in API responses,
// shared by GET /days/today and PATCH /sets/:id so they can't drift apart.

export const setColumns = {
  id: sets.id,
  setNo: sets.setNo,
  prescription: sets.prescription,
  targetReps: sets.targetReps,
  targetRepsMax: sets.targetRepsMax,
  targetRpe: sets.targetRpe,
  targetRpeMax: sets.targetRpeMax,
  targetPct: sets.targetPct,
  targetWeight: sets.targetWeight, // the coach's kg (#64): the logging sheet starts at it
  weight: sets.weight,
  weightText: sets.weightText, // an accessory's weight as text (#84); weight is null then
  reps: sets.reps,
  rpe: sets.rpe,
  rpeMax: sets.rpeMax,
  completedAt: sets.completedAt,
};

export type SetRow = Pick<
  typeof sets.$inferSelect,
  | "id"
  | "setNo"
  | "prescription"
  | "targetReps"
  | "targetRepsMax"
  | "targetRpe"
  | "targetRpeMax"
  | "targetPct"
  | "targetWeight"
  | "weight"
  | "weightText"
  | "reps"
  | "rpe"
  | "rpeMax"
  | "completedAt"
>;

// The client only needs to know whether a set is done, not when.
export function toSetResponse({ completedAt, ...set }: SetRow) {
  return { ...set, completed: completedAt !== null };
}
