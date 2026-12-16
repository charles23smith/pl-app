import { describe, expect, it } from "vitest";
import {
  addDays,
  blockLayout,
  blockPlace,
  type CalendarDay,
  calendarToday,
  dateOf,
  defaultStartDate,
  isIsoDate,
  missedThisWeek,
  weekdayOfDate,
} from "./calendar.js";

// Weeks as lists of headings; "Rest" days are written "Sunday|rest". `done` = ids whose sets are all logged.
// Ids are week * 10 + position.
function block(weeks: string[][], done: number[] = []): CalendarDay[] {
  return weeks.flatMap((days, w) =>
    days.map((heading, p) => {
      const [name, kind] = heading.split("|");
      const id = (w + 1) * 10 + p + 1;
      const rest = kind === "rest";
      return { id, week: w + 1, position: p + 1, name, rest, totalSets: rest ? 0 : 3, incompleteSets: rest || done.includes(id) ? 0 : 3 };
    }),
  );
}
const dates = (days: CalendarDay[], startsOn: string) => {
  const layout = blockLayout(days);
  return days.map((d) => `${d.name.split(" ")[0]} ${dateOf(layout, startsOn, d.id) ?? "—"}`);
};

// The real sheet: a 3-day Deload (Sunday to Tuesday), then weeks from Wednesday to Tuesday.
const REAL = [
  ["Sunday|rest", "Monday(1st SQ/1stBP)", "Tuesday|rest"],
  ["Wednesday (1st DL/3rd BP)", "Thursday", "Friday (2nd SQ)", "Saturday (2nd DL/4th BP)", "Sunday|rest", "Monday(1st SQ/1stBP)", "Tuesday|rest"],
  ["Wednesday (1st DL/3rd BP)"],
];
// 2026-12-13 is a Sunday; 2026-12-15 a Tuesday.

describe("dates", () => {
  it("follow the weekdays, and a short first week runs straight into the next", () => {
    expect(dates(block(REAL), "2026-12-13")).toEqual([
      "Sunday 2026-12-13",
      "Monday(1st 2026-12-14",
      "Tuesday 2026-12-15",
      "Wednesday 2026-12-16",
      "Thursday 2026-12-17",
      "Friday 2026-12-18",
      "Saturday 2026-12-19",
      "Sunday 2026-12-20",
      "Monday(1st 2026-12-21",
      "Tuesday 2026-12-22",
      "Wednesday 2026-12-23",
    ]);
  });

  it("skip the weekdays a week doesn't list (blocks imported before #69)", () => {
    expect(dates(block([["Wed", "Sat"], ["Wed"]]), "2026-12-16")).toEqual(["Wed 2026-12-16", "Sat 2026-12-19", "Wed 2026-12-23"]);
  });

  it("a week out of weekday order gets none, and the next week starts after its furthest day", () => {
    const days = block([["Wednesday", "Thursday", "Sunday|rest", "Saturday"], ["Wednesday", "Friday"]]);
    expect(dates(days, "2026-12-16")).toEqual([
      "Wednesday —",
      "Thursday —",
      "Sunday —",
      "Saturday —",
      "Wednesday 2026-12-23",
      "Friday 2026-12-25",
    ]);
  });

  it("a heading without a weekday stops the dating from that week on", () => {
    const days = block([["Monday", "Tuesday"], ["Heavy day"], ["Monday"]]);
    expect(dates(days, "2026-12-14")).toEqual(["Monday 2026-12-14", "Tuesday 2026-12-15", "Heavy —", "Monday —"]);
  });

  it("the next week starts after this one ends, even when its first weekday came up mid-week", () => {
    const days = block([["Sunday|rest", "Monday", "Tuesday|rest"], ["Monday", "Wednesday"]]);
    expect(dates(days, "2026-12-13")).toEqual([
      "Sunday 2026-12-13",
      "Monday 2026-12-14",
      "Tuesday 2026-12-15",
      "Monday 2026-12-21",
      "Wednesday 2026-12-23",
    ]);
  });

  it("a block whose first day has no weekday can't have dates at all", () => {
    const layout = blockLayout(block([["Bench Volume", "Squat & Deadlift Volume"]]));
    expect(layout.startWeekday).toBeNull();
    expect([...layout.offsets.values()]).toEqual([null, null]);
  });

  it("no start date, no dates", () => {
    const days = block(REAL);
    expect(dateOf(blockLayout(days), null, days[0].id)).toBeNull();
  });
});

describe("the start date", () => {
  it("can be any day: it gets the sheet's session for its weekday, and every day stays on its weekday", () => {
    // Started on Wednesday the 16th: the Deload (Sunday to Tuesday) falls on the 13th to 15th, before it.
    expect(dates(block(REAL), "2026-12-16")).toEqual(dates(block(REAL), "2026-12-13"));
    expect(dates(block(REAL), "2026-12-16").slice(2, 5)).toEqual(["Tuesday 2026-12-15", "Wednesday 2026-12-16", "Thursday 2026-12-17"]);
    // Started on the Saturday before: the sheet's first Sunday is the next day.
    expect(dates(block(REAL), "2026-12-12")[0]).toBe("Sunday 2026-12-06");
  });

  it("is Week 1 · Day 1; the count goes on in 7-day weeks, and nothing before it is in a week", () => {
    expect(blockPlace("2026-12-16", "2026-12-16")).toEqual({ week: 1, day: 1 });
    expect(blockPlace("2026-12-16", "2026-12-22")).toEqual({ week: 1, day: 7 });
    expect(blockPlace("2026-12-16", "2026-12-23")).toEqual({ week: 2, day: 1 });
    expect(blockPlace("2026-12-16", "2027-01-06")).toEqual({ week: 4, day: 1 });
    expect(blockPlace("2026-12-16", "2026-12-15")).toBeNull();
    expect(blockPlace(null, "2026-12-16")).toBeNull();
    expect(blockPlace("2026-12-16", null)).toBeNull();
  });

  describe("default: the sheet's first day, with the next session not yet done on its next weekday", () => {
    it("a fresh block starts on the next Week 1 first weekday", () => {
      const days = block([["Wednesday", "Friday"]]);
      expect(defaultStartDate(days, blockLayout(days), "2026-12-15")).toBe("2026-12-16"); // Tue → Wed
    });

    it("…today, when today is that weekday", () => {
      const days = block([["Tuesday", "Friday"]]);
      expect(defaultStartDate(days, blockLayout(days), "2026-12-15")).toBe("2026-12-15");
    });

    it("partly logged: the next session to do goes on its next weekday, so nothing is missed", () => {
      // Done: the Deload's Monday and Week 2 Wednesday to Saturday. Next: Week 2's Monday, the 21st.
      const days = block(REAL, [12, 21, 22, 23, 24]);
      const start = defaultStartDate(days, blockLayout(days), "2026-12-15")!;
      expect(start).toBe("2026-12-13");
      expect(dateOf(blockLayout(days), start, 26)).toBe("2026-12-21");
    });

    it("all logged: the last session goes on the latest date that's its weekday", () => {
      const days = block(REAL, [12, 21, 22, 23, 24, 26, 31]);
      const start = defaultStartDate(days, blockLayout(days), "2026-12-15")!;
      expect(dateOf(blockLayout(days), start, 31)).toBe("2026-12-09"); // the Wednesday before the 15th
      expect(start).toBe("2026-11-29");
    });

    it("…the last session, not a rest day after it", () => {
      const days = block([["Wednesday", "Thursday|rest"]], [11]);
      expect(defaultStartDate(days, blockLayout(days), "2026-12-16")).toBe("2026-12-16"); // Wednesday is today
    });

    it("none for a block that can't have dates", () => {
      const days = block([["Bench Volume"]]);
      expect(defaultStartDate(days, blockLayout(days), "2026-12-15")).toBeNull();
    });
  });
});

// The real sheet started on Wednesday the 16th: the Deload (ids 11-13) falls on the 13th to 15th, before it.
// Ids: 21 Wed 16, 22 Thu 17, 23 Fri 18, 24 Sat 19, 25 Sun 20 (rest), 26 Mon 21, 27 Tue 22 (rest), 31 Wed 23.
const START = "2026-12-16";
const today = (days: CalendarDay[], date: string, startsOn: string | null = START) => calendarToday(days, blockLayout(days), startsOn, date);

describe("today, by the calendar (#72)", () => {
  it("is the day dated today, whatever is logged before it", () => {
    expect(today(block(REAL), "2026-12-17")).toEqual({ status: "date", id: 22 }); // Wednesday not logged: still Thursday
    expect(today(block(REAL, [21, 22]), "2026-12-17")).toEqual({ status: "date", id: 22 });
  });

  it("can be a rest day", () => {
    expect(today(block(REAL), "2026-12-20")).toEqual({ status: "date", id: 25 });
  });

  it("before the start date: Week 1 · Day 1, even with sheet days dated before it", () => {
    expect(today(block(REAL), "2026-12-14")).toEqual({ status: "before", id: 21 }); // not the Deload's Monday
    expect(today(block(REAL), "2026-12-01")).toEqual({ status: "before", id: 21 });
  });

  it("after the last day: the last training day", () => {
    expect(today(block(REAL), "2026-12-24")).toEqual({ status: "finished", id: 31 });
    expect(today(block([["Wednesday", "Thursday|rest"]]), "2026-12-20")).toEqual({ status: "finished", id: 11 });
  });

  it("a date the sheet has nothing on: the next day", () => {
    const days = block([["Monday", "Wednesday"], ["Monday"]]); // Tuesday and Thursday to Sunday unlisted
    expect(today(days, "2026-12-15", "2026-12-14")).toEqual({ status: "gap", id: 12 });
    expect(today(days, "2026-12-17", "2026-12-14")).toEqual({ status: "gap", id: 21 });
  });

  it("two sessions on one weekday: the one still to do", () => {
    const days = block([["Monday AM", "Monday PM"]], [11]);
    expect(today(days, "2026-12-14", "2026-12-14")).toEqual({ status: "date", id: 12 });
  });

  it("days that can't be dated: undated, for the caller to fall back on", () => {
    // Week 2 is out of weekday order: Wednesday the 16th to Sunday the 20th can't be dated.
    const days = block([["Monday"], ["Wednesday", "Sunday", "Saturday"], ["Monday"]]);
    expect(today(days, "2026-12-17", "2026-12-14")).toEqual({ status: "undated", id: null });
    expect(today(days, "2026-12-21", "2026-12-14")).toEqual({ status: "date", id: 31 });
    // Nothing is dated after a heading without a weekday.
    expect(today(block([["Monday"], ["Heavy day"]]), "2026-12-20", "2026-12-14")).toEqual({ status: "undated", id: null });
  });

  it("none without a start date, or for a block that can't have dates", () => {
    expect(today(block(REAL), "2026-12-17", null)).toBeNull();
    expect(today(block([["Bench Volume"]]), "2026-12-17")).toBeNull();
  });
});

describe("missed this week (#72)", () => {
  const missed = (days: CalendarDay[], date: string) => missedThisWeek(days, blockLayout(days), START, date).map((m) => `${m.id} ${m.date}`);

  it("lists the unlogged sessions earlier this week, in date order", () => {
    expect(missed(block(REAL), "2026-12-19")).toEqual(["21 2026-12-16", "22 2026-12-17", "23 2026-12-18"]);
    expect(missed(block(REAL, [22]), "2026-12-19")).toEqual(["21 2026-12-16", "23 2026-12-18"]);
  });

  it("not today itself, rest days, or anything before the start date (the Deload)", () => {
    expect(missed(block(REAL), "2026-12-17")).toEqual(["21 2026-12-16"]);
    expect(missed(block(REAL), "2026-12-14")).toEqual([]);
  });

  it("only this week: a new week starts clean", () => {
    expect(missed(block(REAL), "2026-12-23")).toEqual([]);
  });
});

describe("date helpers", () => {
  it("read only real calendar dates", () => {
    expect(isIsoDate("2026-12-15")).toBe(true);
    expect(isIsoDate("2026-02-30")).toBe(false);
    expect(isIsoDate("2026-2-3")).toBe(false);
    expect(isIsoDate("15/12/2026")).toBe(false);
  });

  it("count days across months, years and leap days", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2026-12-13", -14)).toBe("2026-11-29");
  });

  it("weekdays start on Monday", () => {
    expect(weekdayOfDate("2026-12-14")).toBe(0);
    expect(weekdayOfDate("2026-12-15")).toBe(1);
    expect(weekdayOfDate("2026-12-13")).toBe(6);
  });
});
