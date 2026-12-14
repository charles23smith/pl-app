import type { Day, DayExercise } from '../api/types'

// Small pure helpers for working with one row (day exercise) inside a day. They never mutate: they return
// new objects, which is what lets React notice the change (and lets us compare "is this still the value we
// put there?").

export function findExercise(day: Day, dayExerciseId: number): DayExercise | null {
  return day.exercises.find((e) => e.dayExerciseId === dayExerciseId) ?? null
}

// Returns a new day with one exercise replaced by update(currentExercise).
export function replaceExercise(day: Day, dayExerciseId: number, update: (current: DayExercise) => DayExercise): Day {
  return {
    ...day,
    exercises: day.exercises.map((e) => (e.dayExerciseId === dayExerciseId ? update(e) : e)),
  }
}
