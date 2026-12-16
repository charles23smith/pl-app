// The block's calendar (#73): which date each day falls on. Pure, no database.
//
// The sheet never gives dates, only "Week 3" and weekday headings ("Wednesday (1st DL/3rd BP)"). Every day
// stays on its own weekday; the block gets ONE start date, any day of the week, which is where the lifter
// counts from: it is Week 1 · Day 1, and the block is lined up so that date gets the sheet's session for its
// weekday (the sheet's first day goes on the latest date on or before it that is its weekday). The days are
// laid out from the weekdays:
// - In a week, each day is its weekday counted forward from the week's first day (Wed 0, Thu 1, Sat 3).
// - The next week starts on the first date after this week's last day that is its first weekday. Weeks
//   aren't always 7 days: the real sheet opens with a 3-day Deload (Sunday to Tuesday) before Week 1's
//   Wednesday.
// - A week whose days aren't in weekday order (Wed, Thu, Sun, Sat) gets no dates: which date each day is
//   can't be known. Later weeks still get theirs.
// - A day heading without a weekday (a hand-made program's "Bench Volume") stops the dating there.
//
// Dates are "2026-12-15" strings and all arithmetic is on UTC midnights, so no time zone can shift a day.

import { WEEKDAYS, weekdayOf } from "./weekdays.js";

export type IsoDate = string;

export type CalendarDay = {
  id: number;
  week: number;
  position: number; // place in the week, rest days included
  name: string; // the heading, starting with a weekday
  rest: boolean;
  totalSets: number;
  incompleteSets: number;
};

// Where the days fall: days since the block's first day (null = can't be dated), and the weekday Week 1
// starts on (null = the block can't have dates at all).
export type Layout = { startWeekday: number | null; offsets: Map<number, number | null> };

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 86_400_000;

export function isIsoDate(text: string): boolean {
  const m = ISO.exec(text);
  if (!m) return false;
  const d = new Date(toUtc(text));
  return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() + 1 === Number(m[2]) && d.getUTCDate() === Number(m[3]);
}

function toUtc(date: IsoDate): number {
  const [y, m, d] = date.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

export function addDays(date: IsoDate, days: number): IsoDate {
  return new Date(toUtc(date) + days * DAY_MS).toISOString().slice(0, 10);
}

// 0 = Monday … 6 = Sunday, like weekdayOf.
export function weekdayOfDate(date: IsoDate): number {
  return (new Date(toUtc(date)).getUTCDay() + 6) % 7;
}

function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
}

export function weekdayName(weekday: number): string {
  return WEEKDAYS[weekday];
}

export function blockLayout(days: CalendarDay[]): Layout {
  const offsets = new Map<number, number | null>(days.map((d) => [d.id, null]));
  const byWeek = new Map<number, CalendarDay[]>();
  for (const d of days) byWeek.set(d.week, [...(byWeek.get(d.week) ?? []), d]);
  const weeks = [...byWeek.entries()]
    .sort(([a], [b]) => a - b)
    .map(([, ds]) => ds.toSorted((a, b) => a.position - b.position));
  const startWeekday = weeks.length > 0 ? weekdayOf(weeks[0][0].name) : null;
  if (startWeekday === null) return { startWeekday: null, offsets };

  const weekdayAt = (offset: number) => (startWeekday + offset) % 7;
  let lastOffset = -1; // the last day accounted for, in days since the block's first day
  for (const week of weeks) {
    const first = weekdayOf(week[0].name);
    if (first === null) break; // can't tell where this week starts, or anything after it
    const start = lastOffset + 1 + ((first - weekdayAt(lastOffset + 1) + 7) % 7);
    const inWeek = week.map((d) => {
      const w = weekdayOf(d.name);
      return w === null ? null : (w - first + 7) % 7;
    });
    const inOrder = inWeek.every((o, j) => o !== null && (j === 0 || o >= inWeek[j - 1]!));
    if (inOrder) week.forEach((d, j) => offsets.set(d.id, start + inWeek[j]!));
    // An undated week still takes up its days: the next week starts after the furthest weekday it names.
    lastOffset = start + Math.max(0, ...inWeek.filter((o) => o !== null));
  }
  return { startWeekday, offsets };
}

// The date of the sheet's first day: the latest date on or before the start date that is its weekday, so the
// start date gets whatever the sheet has on that weekday. Days before the start come before Week 1.
function firstDayDate(layout: Layout, startsOn: IsoDate): IsoDate | null {
  if (layout.startWeekday === null) return null;
  return addDays(startsOn, -((weekdayOfDate(startsOn) - layout.startWeekday + 7) % 7));
}

// The date of a day, given the block's start date; null when either is unknown.
export function dateOf(layout: Layout, startsOn: IsoDate | null, dayId: number): IsoDate | null {
  const offset = layout.offsets.get(dayId);
  const first = startsOn === null ? null : firstDayDate(layout, startsOn);
  return first === null || offset == null ? null : addDays(first, offset);
}

// Where a date sits as the lifter counts it: the start date is Week 1 · Day 1, then 7-day weeks.
// null before the start (or without one).
export function blockPlace(startsOn: IsoDate | null, date: IsoDate | null): { week: number; day: number } | null {
  if (startsOn === null || date === null) return null;
  const n = daysBetween(startsOn, date);
  return n < 0 ? null : { week: Math.floor(n / 7) + 1, day: (n % 7) + 1 };
}

// The start date to suggest, given the date on the phone: the date of the sheet's first day, with the first
// session not yet done on the next date that is its weekday (today included), so importing never marks
// anything as missed. A fresh block starts at its beginning; one re-imported halfway lands on the week you're
// in. When every session is done, the last one goes on the latest date that is its weekday (today included).
export function defaultStartDate(days: CalendarDay[], layout: Layout, today: IsoDate): IsoDate | null {
  if (layout.startWeekday === null) return null;
  const dated = days
    .filter((d) => !d.rest && d.totalSets > 0 && layout.offsets.get(d.id) != null)
    .sort((a, b) => a.week - b.week || a.position - b.position);
  const next = dated.find((d) => d.incompleteSets > 0);
  const anchor = next ?? dated.at(-1);
  const offset = anchor ? layout.offsets.get(anchor.id)! : 0;
  const weekday = (layout.startWeekday + offset) % 7;
  const shift = (weekday - weekdayOfDate(today) + 7) % 7; // days until that weekday, today included
  const anchorDate = next || !anchor ? addDays(today, shift) : addDays(today, shift === 0 ? 0 : shift - 7);
  return addDays(anchorDate, -offset);
}
