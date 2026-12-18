import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { blockCalendar, buildPreview } from "./preview.js";

// The template new users copy (#81): docs/template-program.csv, uploaded to Google Sheets as is.
// It must import cleanly with nothing to fix, or a new user's first import starts with an error.
const csv = readFileSync(new URL("../../../docs/template-program.csv", import.meta.url), "utf8");
// No quoted cells in the template (checked when it's written), so a plain split is a faithful read.
const values = csv.trimEnd().split(/\r?\n/).map((line) => line.split(","));
const preview = buildPreview(values, new Map());

describe("template program (docs/template-program.csv)", () => {
  it("imports with no problems and nothing skipped", () => {
    expect(preview.problems).toEqual([]);
    expect(preview.skipped).toEqual([]);
  });

  // Tuesday is written as a rest day, to show how; weekdays with no heading are rest days too.
  it("has three weeks of Monday, Wednesday and Friday, the other days rest", () => {
    expect(preview.weeks.map((w) => w.label)).toEqual(["Week 1", "Week 2", "Week 3"]);
    for (const week of preview.weeks) {
      expect(week.days.map((d) => d.name)).toEqual(["Monday (squat focus)", "Wednesday (bench focus)", "Friday (deadlift focus)"]);
      expect(week.restDays.map((r) => r.name)).toEqual(["Tuesday", "Thursday", "Saturday", "Sunday"]);
    }
  });

  it("guesses every exercise's category, so the preview asks nothing", () => {
    expect(Object.fromEntries(preview.exercises.map((e) => [e.name, e.category]))).toEqual({
      Squat: "squat",
      "Bench Press": "bench",
      "Barbell Row": "accessory",
      "Romanian Deadlift": "accessory",
      "Lat Pulldown": "accessory",
      Deadlift: "deadlift",
      "Leg Curl": "accessory",
    });
  });

  it("reads every prescription: a top set, a backdown, an RPE range, reps without an RPE", () => {
    const monday = preview.weeks[0].days[0].exercises;
    expect(monday.map((e) => [e.name, e.sets.length, e.sets[0].prescription])).toEqual([
      ["Squat", 1, "1x3@8"],
      ["Squat", 3, "3x5@-10%"],
      ["Bench Press", 4, "4x6@7"],
      ["Barbell Row", 3, "3x10@8"],
    ]);
    const wednesday = preview.weeks[0].days[1].exercises;
    expect(wednesday[1].sets[0]).toMatchObject({ rpeMin: 7, rpeMax: 8 });
    expect(wednesday[3].sets[0]).toMatchObject({ repsMin: 12, repsMax: 12, rpeMin: null });
    const friday = preview.weeks[0].days[2].exercises;
    expect(friday[3].sets[0]).toMatchObject({ repsMin: 12, repsMax: 15 });
  });

  it("starts on a Monday, so the preview can offer a start date", () => {
    expect(blockCalendar(preview, "2026-12-16").startWeekday).toBe("Monday");
  });

  it("has nothing logged yet", () => {
    const sets = preview.weeks.flatMap((w) => w.days.flatMap((d) => d.exercises.flatMap((e) => e.sets)));
    expect(sets.every((s) => !s.done && s.weight === null)).toBe(true);
  });
});
