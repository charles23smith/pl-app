// Weekday names in the coach's day headings ("Wednesday (1st DL/3rd BP)", "Thurs", "Sat"). Shared by the
// sheet parser (finding day headings, #69's skipped days) and the block's calendar (#73).

export const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

export const WEEKDAY = /^(monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tues?|wed|thur?s?|fri|sat|sun)\b/i;

// 0 = Monday … 6 = Sunday, from the start of a heading; null if it doesn't start with a weekday
// (a hand-made program's "Bench Volume").
export function weekdayOf(heading: string): number | null {
  const m = WEEKDAY.exec(heading.trim());
  if (!m) return null;
  const word = m[1].slice(0, 3).toLowerCase();
  return WEEKDAYS.findIndex((w) => w.slice(0, 3).toLowerCase() === word);
}
