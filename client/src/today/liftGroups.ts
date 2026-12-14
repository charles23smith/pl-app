import type { Category, DayExercise } from '../api/types'

// Today can show a day's rows two ways (#53):
// - checklist: main lifts first (squat, bench, deadlift), accessories last;
// - by lift: one tab per lift, only for lifts the day has.
// Within a group the coach's order is kept. Pure, so it's unit tested.

export type LiftGroup = { category: Category; label: string; exercises: DayExercise[] }

const ORDER: { category: Category; label: string }[] = [
  { category: 'squat', label: 'Squat' },
  { category: 'bench', label: 'Bench' },
  { category: 'deadlift', label: 'Deadlift' },
  { category: 'accessory', label: 'Accessories' },
]

// The day's rows grouped by lift, in the order above; lifts the day doesn't have are left out.
export function groupByLift(exercises: DayExercise[]): LiftGroup[] {
  const inCoachOrder = [...exercises].sort((a, b) => a.position - b.position)
  return ORDER.map(({ category, label }) => ({
    category,
    label,
    exercises: inCoachOrder.filter((e) => e.category === category),
  })).filter((g) => g.exercises.length > 0)
}

// The checklist: every row, main lifts first, accessories last.
export function checklistOrder(exercises: DayExercise[]): DayExercise[] {
  return groupByLift(exercises).flatMap((g) => g.exercises)
}

// Which tab to show: the one chosen, if this day has it; otherwise the first tab the day has.
export function tabToShow(groups: LiftGroup[], chosen: Category | null): Category | null {
  return groups.find((g) => g.category === chosen)?.category ?? groups[0]?.category ?? null
}
