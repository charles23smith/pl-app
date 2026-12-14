import { useState } from 'react'
import { findSet } from './daySets'
import { SetSheet } from './SetSheet'
import { TodayView } from './TodayView'
import { useToday } from './useToday'

// Connects the data (useToday) to the view (TodayView) and the logging sheet.
// onUnauthorized: the session is gone (401), so the app should show the Login screen.
export function TodayScreen({ onUnauthorized }: { onUnauthorized: () => void }) {
  const { state, reload, saveSet, saveError, dismissSaveError } = useToday(onUnauthorized)
  // Only the id is stored; the set itself is looked up fresh, so the sheet never shows stale data.
  const [openSetId, setOpenSetId] = useState<number | null>(null)
  const open = state.status === 'ready' && openSetId !== null ? findSet(state.day, openSetId) : null

  return (
    <>
      <TodayView
        state={state}
        onRetry={reload}
        onSelectSet={setOpenSetId}
        saveError={saveError}
        onDismissSaveError={dismissSaveError}
      />
      {open && (
        <SetSheet
          key={open.set.id} // a different set gets a fresh sheet (fresh fields)
          exercise={open.exercise}
          set={open.set}
          onClose={() => setOpenSetId(null)}
          onSave={(changes) => {
            setOpenSetId(null) // close at once: the row already shows the new values (optimistic)
            void saveSet(open.set.id, changes)
          }}
        />
      )}
    </>
  )
}
