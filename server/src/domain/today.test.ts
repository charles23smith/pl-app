import { describe, expect, it } from "vitest";
import { type DaySummary, dayNeighbours, lastDay, pickToday } from "./today.js";

// A day at `position` in its week with `sets` sets, `left` of them not done yet.
const day = (id: number, week: number, position: number, sets = 3, left = sets): DaySummary => ({
  id,
  week,
  position,
  rest: false,
  totalSets: sets,
  incompleteSets: left,
});
const rest = (id: number, week: number, position: number): DaySummary => ({
  id,
  week,
  position,
  rest: true,
  totalSets: 0,
  incompleteSets: 0,
});

// Deliberately out of order, with a day that has no sets (id 4) between two training days.
const program = [
  day(5, 2, 1),
  day(1, 1, 1, 3, 0),
  day(3, 1, 3),
  day(2, 1, 2, 3, 0),
  day(4, 1, 4, 0, 0),
  day(6, 2, 2),
];

describe("pickToday", () => {
  it("picks the first unfinished day in program order", () => {
    expect(pickToday(program)).toBe(3);
  });

  it("returns null when every set is done", () => {
    expect(pickToday([day(1, 1, 1, 3, 0), day(2, 1, 2, 2, 0)])).toBeNull();
  });
});

describe("dayNeighbours", () => {
  it("steps to the days either side, logged or not", () => {
    expect(dayNeighbours(program, 2)).toEqual({ previousDayId: 1, nextDayId: 3 });
  });

  it("crosses into the next week, skipping a day with no sets", () => {
    expect(dayNeighbours(program, 3)).toEqual({ previousDayId: 2, nextDayId: 5 });
    expect(dayNeighbours(program, 5)).toEqual({ previousDayId: 3, nextDayId: 6 });
  });

  it("has no previous day on the first day and no next day on the last", () => {
    expect(dayNeighbours(program, 1)).toEqual({ previousDayId: null, nextDayId: 2 });
    expect(dayNeighbours(program, 6)).toEqual({ previousDayId: 5, nextDayId: null });
  });

  it("returns null for a day with no sets or one not in the program", () => {
    expect(dayNeighbours(program, 4)).toBeNull();
    expect(dayNeighbours(program, 99)).toBeNull();
  });

  it("a program of one day has no neighbours", () => {
    expect(dayNeighbours([day(7, 1, 1)], 7)).toEqual({ previousDayId: null, nextDayId: null });
  });
});

describe("lastDay", () => {
  it("is the last training day, ignoring days with no sets", () => {
    expect(lastDay([...program, day(8, 2, 3, 0, 0)])).toBe(6);
  });

  it("is null for a program with no sets", () => {
    expect(lastDay([day(1, 1, 1, 0, 0)])).toBeNull();
  });
});

// Rest days (#65) at the start of week 1, in the middle and at the end of week 1, and at the start of week 2.
//   week 1: rest 10 · day 11 (done) · rest 12 · day 13 · rest 14
//   week 2: rest 20 · day 21
const withRest = [day(21, 2, 2), rest(14, 1, 5), day(13, 1, 4), rest(20, 2, 1), rest(12, 1, 3), day(11, 1, 2, 3, 0), rest(10, 1, 1)];

describe("rest days (#65)", () => {
  it("are never today, even when nothing is logged yet", () => {
    expect(pickToday(withRest)).toBe(13);
    expect(pickToday([rest(1, 1, 1), day(2, 1, 2)])).toBe(2);
  });

  it("are stepped through at the start, middle and end of a week, and across weeks", () => {
    expect(dayNeighbours(withRest, 10)).toEqual({ previousDayId: null, nextDayId: 11 });
    expect(dayNeighbours(withRest, 11)).toEqual({ previousDayId: 10, nextDayId: 12 });
    expect(dayNeighbours(withRest, 12)).toEqual({ previousDayId: 11, nextDayId: 13 });
    expect(dayNeighbours(withRest, 14)).toEqual({ previousDayId: 13, nextDayId: 20 });
    expect(dayNeighbours(withRest, 21)).toEqual({ previousDayId: 20, nextDayId: null });
  });

  it("aren't the last day to look back on", () => {
    expect(lastDay([day(1, 1, 1), rest(2, 1, 2)])).toBe(1);
  });
});
