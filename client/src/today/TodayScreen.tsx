import { useState } from 'react'
import { localToday } from '../dates'
import { InstallButton } from '../onboarding/InstallButton'
import { findExercise } from './daySets'
import { RowSheet } from './RowSheet'
import { TodayView } from './TodayView'
import { useNewWeeks } from './useNewWeeks'
import { useToday } from './useToday'

// Connects the data (useToday) to the view (TodayView) and the logging sheet.
// onUnauthorized: the session is gone (401), so the app should show the Login screen.
// onImport: open the Import screen (offered when there's no program yet).
export function TodayScreen({ onUnauthorized, onImport }: { onUnauthorized: () => void; onImport: () => void }) {
  const { state, reload, showDay, navigating, saveRow, writeToSheet, setStartDate, setTopSet, setCategory, actionError, dismissActionError } =
    useToday(onUnauthorized)
  // Only the id is stored; the row itself is looked up fresh, so the sheet never shows stale data.
  const [openRowId, setOpenRowId] = useState<number | null>(null)
  const [atTopSet, setAtTopSet] = useState(false) // opened from "Change top set" (#66): focus the top set picker
  const openRow = (id: number | null, topSet = false) => {
    setOpenRowId(id)
    setAtTopSet(topSet)
  }
  const open = state.status === 'ready' && openRowId !== null ? findExercise(state.day, openRowId) : null
  // The coach's new weeks (#108): once added, the day on screen is fetched again, so › reaches them
  const shownDayId = state.status === 'ready' ? state.day.id : null
  const newWeeks = useNewWeeks(state.status === 'ready' ? state.day.program : null, () => {
    if (shownDayId !== null) showDay(shownDayId)
  })

  return (
    <>
      <InstallButton />
      <TodayView
        state={state}
        onRetry={reload}
        onShowDay={showDay}
        navigating={navigating}
        onImport={onImport}
        onSelectRow={(id) => openRow(id)}
        onChangeTopSet={(id) => openRow(id, true)}
        onWriteToSheet={(id) => void writeToSheet(id)}
        today={localToday()}
        onSetStartDate={setStartDate}
        actionError={actionError}
        onDismissActionError={dismissActionError}
        newWeeks={newWeeks}
      />
      {open && (
        <RowSheet
          key={open.dayExerciseId} // a different row gets a fresh sheet (fresh fields)
          exercise={open}
          dayRows={state.status === 'ready' ? state.day.exercises : []}
          focusTopSet={atTopSet}
          onSetTopSet={(topRowId, topSetNo) => setTopSet(open.dayExerciseId, topRowId, topSetNo)}
          onSetCategory={(category) => setCategory(open.exerciseId, category)}
          onClose={() => openRow(null)}
          onSave={(sets, notes) => {
            openRow(null) // close at once: the row already shows the new values (optimistic)
            void saveRow(open.dayExerciseId, sets, notes !== open.notes ? notes : undefined) // notes only if changed
          }}
        />
      )}
    </>
  )
}
