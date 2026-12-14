import type { WorkoutSet } from '../api/types'

// "5 reps @ RPE 7.5" / "8 reps @ 70%" / "5 reps"
export function formatTarget(set: WorkoutSet): string {
  const reps = set.targetReps === null ? '' : `${set.targetReps} ${set.targetReps === 1 ? 'rep' : 'reps'}`
  const intensity =
    set.targetRpe !== null ? `RPE ${set.targetRpe}` : set.targetPct !== null ? `${set.targetPct}%` : ''
  if (reps && intensity) return `${reps} @ ${intensity}`
  return reps || intensity || 'No target'
}

// "405 lb × 4 @ 8" / "× 10" (bodyweight) / null when nothing is logged yet
export function formatLogged(set: WorkoutSet): string | null {
  if (set.weight === null && set.reps === null && set.rpe === null) return null
  const parts = [
    set.weight !== null ? `${set.weight} lb` : '',
    set.reps !== null ? `× ${set.reps}` : '',
    set.rpe !== null ? `@ ${set.rpe}` : '',
  ]
  return parts.filter(Boolean).join(' ')
}
