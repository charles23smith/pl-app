import { TodayView } from './TodayView'
import { useToday } from './useToday'

// Connects the data (useToday) to the view (TodayView).
export function TodayScreen() {
  const { state, reload } = useToday()
  return <TodayView state={state} onRetry={reload} />
}
