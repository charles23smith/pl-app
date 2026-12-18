import type { Category } from '../api/types'
import type { ProgramPreview, SheetProblem } from './importApi'

// The cells the preview asks the user to check. An accessory's Weight cell in words ("stack 12") is its
// weight (#84), so there's nothing to check. Follows the categories as chosen on the preview: changing an
// exercise to or from accessory hides or shows its problem.
export function problemsToCheck(preview: ProgramPreview, categories: Record<string, Category | null>): SheetProblem[] {
  const categoryOf = (name: string) => {
    const e = preview.exercises.find((x) => x.name.toLowerCase() === name.toLowerCase()) // names match in any case
    return e ? categories[e.name] : null
  }
  return preview.problems.filter((p) => !(p.textWeightFor && categoryOf(p.textWeightFor) === 'accessory'))
}
