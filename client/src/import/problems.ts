import type { ProgramPreview, SheetProblem } from './importApi'

// The cells the preview asks the user to check. An accessory's Weight cell in words ("stack 12") is its
// weight (#84), so there's nothing to check. The categories are the ones the import will use (#97): each
// exercise's saved or guessed one, and an accessory where there's no guess.
export function problemsToCheck(preview: ProgramPreview): SheetProblem[] {
  const categoryOf = (name: string) => {
    const e = preview.exercises.find((x) => x.name.toLowerCase() === name.toLowerCase()) // names match in any case
    return e ? (e.category ?? 'accessory') : null
  }
  return preview.problems.filter((p) => !(p.textWeightFor && categoryOf(p.textWeightFor) === 'accessory'))
}
