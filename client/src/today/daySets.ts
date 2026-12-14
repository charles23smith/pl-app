import type { Day, DayExercise, WorkoutSet } from '../api/types'

// Small pure helpers for working with one set inside a day. They never mutate: they return new objects,
// which is what lets React notice the change (and lets us compare "is this still the value we put there?").

export function findSet(day: Day, setId: number): { exercise: DayExercise; set: WorkoutSet } | null {
  for (const exercise of day.exercises) {
    const set = exercise.sets.find((s) => s.id === setId)
    if (set) return { exercise, set }
  }
  return null
}

// Returns a new day with one exercise replaced by update(currentExercise).
export function replaceExercise(day: Day, dayExerciseId: number, update: (current: DayExercise) => DayExercise): Day {
  return {
    ...day,
    exercises: day.exercises.map((e) => (e.dayExerciseId === dayExerciseId ? update(e) : e)),
  }
}

// Returns a new day with one set replaced by update(currentSet). Unchanged parts are reused as-is.
export function replaceSet(day: Day, setId: number, update: (current: WorkoutSet) => WorkoutSet): Day {
  return {
    ...day,
    exercises: day.exercises.map((exercise) =>
      exercise.sets.some((s) => s.id === setId)
        ? { ...exercise, sets: exercise.sets.map((s) => (s.id === setId ? update(s) : s)) }
        : exercise,
    ),
  }
}
