import { TodayView } from './TodayView'
import { useToday } from './useToday'

// Connects the data (useToday) to the view (TodayView).
// onUnauthorized: the session is gone (401), so the app should show the Login screen.
export function TodayScreen({ onUnauthorized }: { onUnauthorized: () => void }) {
  const { state, reload } = useToday(onUnauthorized)
  return <TodayView state={state} onRetry={reload} />
}
