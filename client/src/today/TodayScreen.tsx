import { useState } from 'react'
import { findSet } from './daySets'
import { SetSheet } from './SetSheet'
import { TodayView } from './TodayView'
import { useToday } from './useToday'

// Connects the data (useToday) to the view (TodayView) and the logging sheet.
// onUnauthorized: the session is gone (401), so the app should show the Login screen.
// onImport: open the Import screen (offered when there's no program yet).
export function TodayScreen({ onUnauthorized, onImport }: { onUnauthorized: () => void; onImport: () => void }) {
  const { state, reload, showDay, navigating, saveSet, saveNotes, actionError, dismissActionError } = useToday(onUnauthorized)
  // Only the id is stored; the set itself is looked up fresh, so the sheet never shows stale data.
  const [openSetId, setOpenSetId] = useState<number | null>(null)
  const open = state.status === 'ready' && openSetId !== null ? findSet(state.day, openSetId) : null

  return (
    <>
      <TodayView
        state={state}
        onRetry={reload}
        onShowDay={showDay}
        navigating={navigating}
        onImport={onImport}
        onSelectSet={setOpenSetId}
        actionError={actionError}
        onDismissActionError={dismissActionError}
      />
      {open && (
        <SetSheet
          key={open.set.id} // a different set gets a fresh sheet (fresh fields)
          exercise={open.exercise}
          set={open.set}
          onClose={() => setOpenSetId(null)}
          onSave={(changes, notes) => {
            setOpenSetId(null) // close at once: the row already shows the new values (optimistic)
            void saveSet(open.set.id, changes)
            if (notes !== open.exercise.notes) void saveNotes(open.exercise.dayExerciseId, notes) // only if changed
          }}
        />
      )}
    </>
  )
}
