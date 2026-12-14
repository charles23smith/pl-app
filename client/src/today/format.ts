import type { WorkoutSet } from '../api/types'

// Every weight in the app is in kg (powerlifting is contested in kg). One constant, so the unit is
// written in one place: a later lb/kg setting would only need to change what this is.
export const WEIGHT_UNIT = 'kg'

// "5 reps @ RPE 7.5" / "8–10 reps @ RPE 5–6" / "1 rep @ +10-15kg of top" / "8 reps @ 70%" / "5 reps"
// An intensity that isn't an RPE (a %, "go up") is shown exactly as the coach wrote it.
export function formatTarget(set: WorkoutSet): string {
  const repRange = range(set.targetReps, set.targetRepsMax)
  const reps = repRange === null ? '' : `${repRange} ${repRange === '1' ? 'rep' : 'reps'}`
  const intensity =
    set.targetRpe !== null
      ? `RPE ${range(set.targetRpe, set.targetRpeMax)}`
      : set.targetPct !== null
        ? `${set.targetPct}%`
        : writtenIntensity(set.prescription)
  if (reps && intensity) return `${reps} @ ${intensity}`
  return reps || intensity || 'No target'
}

// 8, 10 → "8–10"; 8, 8 or 8, null → "8"
function range(low: number | null, high: number | null): string | null {
  if (low === null) return null
  return high !== null && high !== low ? `${low}–${high}` : `${low}`
}

// "2x4@-14%" → "-14%"
function writtenIntensity(prescription: string | null): string {
  const at = prescription?.indexOf('@') ?? -1
  return at === -1 ? '' : prescription!.slice(at + 1).trim()
}

// "182.5 kg × 4 @ 8" / "× 10" (bodyweight) / null when nothing is logged yet
export function formatLogged(set: WorkoutSet): string | null {
  if (set.weight === null && set.reps === null && set.rpe === null) return null
  const parts = [
    set.weight !== null ? `${set.weight} ${WEIGHT_UNIT}` : '',
    set.reps !== null ? `× ${set.reps}` : '',
    set.rpe !== null ? `@ ${set.rpe}` : '',
  ]
  return parts.filter(Boolean).join(' ')
}
