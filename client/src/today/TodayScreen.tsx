import { useState } from 'react'
import { localToday } from '../dates'
import { findExercise } from './daySets'
import { RowSheet } from './RowSheet'
import { TodayView } from './TodayView'
import { useToday } from './useToday'

// Connects the data (useToday) to the view (TodayView) and the logging sheet.
// onUnauthorized: the session is gone (401), so the app should show the Login screen.
// onImport: open the Import screen (offered when there's no program yet).
export function TodayScreen({ onUnauthorized, onImport }: { onUnauthorized: () => void; onImport: () => void }) {
  const { state, reload, showDay, navigating, saveRow, writeToSheet, setStartDate, actionError, dismissActionError } =
    useToday(onUnauthorized)
  // Only the id is stored; the row itself is looked up fresh, so the sheet never shows stale data.
  const [openRowId, setOpenRowId] = useState<number | null>(null)
  const open = state.status === 'ready' && openRowId !== null ? findExercise(state.day, openRowId) : null

  return (
    <>
      <TodayView
        state={state}
        onRetry={reload}
        onShowDay={showDay}
        navigating={navigating}
        onImport={onImport}
        onSelectRow={setOpenRowId}
        onWriteToSheet={(id) => void writeToSheet(id)}
        today={localToday()}
        onSetStartDate={setStartDate}
        actionError={actionError}
        onDismissActionError={dismissActionError}
      />
      {open && (
        <RowSheet
          key={open.dayExerciseId} // a different row gets a fresh sheet (fresh fields)
          exercise={open}
          onClose={() => setOpenRowId(null)}
          onSave={(sets, notes) => {
            setOpenRowId(null) // close at once: the row already shows the new values (optimistic)
            void saveRow(open.dayExerciseId, sets, notes !== open.notes ? notes : undefined) // notes only if changed
          }}
        />
      )}
    </>
  )
}
