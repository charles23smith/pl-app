import { describe, expect, test } from "vitest";
import { categorise, guessCategory, normalise } from "./categorise.js";

// Every exercise from the coach's real Week 1 sheet, plus the tricky cases from issue #45.
// One row per name: a miss on a new sheet becomes one more row here, then a keyword fix.
const CASES: [name: string, expected: ReturnType<typeof categorise>][] = [
  // ---- competition lifts are always squat, bench or deadlift, even with an accessory word in them
  ["Competition Squat", "squat"],
  ["Competition Bench (paused)", "bench"],
  ["Competition Deadlift", "deadlift"],
  ["Comp Grip Incline Bench", "bench"], // "incline" would make it an accessory anywhere else
  ["Comp Stance Belt Squat", "squat"], // so would "belt squat"
  ["Comp DL", "deadlift"],
  ["Comp. SQ", "squat"],
  ["Competition Press", "bench"], // in a comp lift, "press" can only be the bench…
  ["Comp Pull", "deadlift"], // …and "pull" only the deadlift
  ["Comp Stance RDL", null], // a main lift, but the name doesn't say which: the athlete picks
  ["Competition Day Warmup", null],
  // "compound" / "compression" are not "comp": normal rules apply
  ["Compound Row", "accessory"],
  ["Compression Sleeve Squat", "squat"],
  // ---- real sheet: deadlift
  ["Comp Deadlift (Ascending)", "deadlift"],
  ["Comp Deadlift", "deadlift"],
  ["Wedge DL", "deadlift"],
  ["Wedge Deadlifts", "deadlift"],
  ["Tempo Deadlift (0:0:3, soft touch)", "deadlift"],
  ["Stiff Leg Deadlift", "accessory"],
  // ---- real sheet: squat
  ["Low Bar Squat", "squat"],
  ["Deep Pause Squat", "squat"],
  ["Belt Squat (Make it squatty)", "accessory"],
  ["Deep Pendulum Squat", "accessory"],
  // ---- real sheet: bench
  ["Comp Bench", "bench"],
  ["Quick Pause Bench", "bench"],
  ["2ct Bench", "bench"],
  ["2ct Pause Comp Bench", "bench"],
  ["Tempo Bench (2:1:0)", "bench"],
  ["Machine Press", "accessory"],
  ["Incline Press Machine", "accessory"],
  ["Incline Pec Dec", "accessory"],
  // ---- real sheet: other accessories
  ["TBar Row", "accessory"],
  ["Lat Row", "accessory"],
  ["Lat Pulldown Machine", "accessory"],
  ["Hamstring Curls", "accessory"],
  ["Leg Extensions", "accessory"],
  ["Tricep Pushdown", "accessory"],
  ["Cable Tricep Pushdowns", "accessory"],
  ["Lateral Raise Machine", "accessory"],
  ["Preacher Curl Machine", "accessory"],
  ["Hip Thrust Machine", "accessory"],
  ["Abductor Machine", "accessory"],
  ["Adductor Machine", "accessory"],
  // ---- tricky cases named in the issue
  ["Romanian Deadlift", "accessory"],
  ["Paused Deadlift", "deadlift"],
  ["Close-Grip Bench", "bench"],
  ["Front Squat", "accessory"],
  // ---- main-lift variations
  ["Pin Squat", "squat"],
  ["Box Squat", "squat"],
  ["Larsen Press", "bench"],
  ["Spoto Press", "bench"],
  ["Pin Press", "bench"],
  ["Deficit Deadlift", "deadlift"],
  ["Block Pulls", "deadlift"],
  ["Sumo Deadlift (no belt)", "deadlift"],
  // ---- accessory keywords win over the lift name
  ["Good Mornings", "accessory"],
  ["Overhead Press", "accessory"],
  ["Dumbbell Bench Press", "accessory"],
  ["Incline Bench", "accessory"],
  ["Bulgarian Split Squat", "accessory"],
  ["Trap Bar Deadlift", "accessory"],
  ["T-Bar Row", "accessory"],
  // ---- abbreviations
  ["SQ", "squat"],
  ["Comp SQ", "squat"],
  ["BP", "bench"],
  ["CGBP", "bench"],
  ["DL", "deadlift"],
  ["RDL", "accessory"],
  ["OHP", "accessory"],
  // ---- case, spacing and punctuation don't matter
  ["Comp. Squat", "squat"],
  ["comp squat", "squat"],
  ["SQUAT", "squat"],
  ["  low   bar  squat  ", "squat"],
  ["stiff-leg deadlift", "accessory"],
  // ---- nothing recognised → accessory (the safe default)
  ["Farmer Walk", "accessory"],
  ["", "accessory"],
];

describe("categorise", () => {
  test.each(CASES)("%s → %s", (name, expected) => {
    expect(categorise(name)).toBe(expected);
  });

  test("covers at least 30 real names (issue #45)", () => {
    expect(CASES.length).toBeGreaterThanOrEqual(30);
  });
});

describe("competition lifts are never accessories", () => {
  // Every name in this file that says comp/competition, plus some that try hard to look like accessories.
  const competitionNames = [
    ...CASES.map(([name]) => name),
    "Comp Bench Machine",
    "Competition Squat on Smith Machine",
    "Comp Deadlift with Dumbbells",
    "Comp Row",
    "COMPETITION curl",
  ].filter((name) => /\bcomp(etition)?\b/i.test(name));

  test("there are plenty of them to check", () => {
    expect(competitionNames.length).toBeGreaterThanOrEqual(15);
  });

  test.each(competitionNames)("%s is not an accessory", (name) => {
    expect(categorise(name)).not.toBe("accessory");
  });

  test("unknown competition lift: null, with the reason", () => {
    expect(guessCategory("Comp Stance RDL")).toEqual({ category: null, matched: "comp" });
  });
});

describe("whole words only", () => {
  // "dl" inside "handle", "row" inside "throw", "sq" inside "squeeze", "lat" inside "plate":
  // none of these should count as a keyword.
  test.each([
    ["Handle Hold", null],
    ["Med Ball Throw", null],
    ["Plate Squeeze", null],
  ])("%s matches no keyword", (name, matched) => {
    expect(guessCategory(name)).toEqual({ category: "accessory", matched });
  });
});

describe("guessCategory says why", () => {
  test("reports the deciding keyword", () => {
    expect(guessCategory("Stiff Leg Deadlift")).toEqual({ category: "accessory", matched: "stiff leg" });
    expect(guessCategory("Wedge Deadlifts")).toEqual({ category: "deadlift", matched: "deadlift" });
  });

  test("matched is null when it fell back to the default", () => {
    expect(guessCategory("Farmer Walk")).toEqual({ category: "accessory", matched: null });
  });
});

describe("normalise", () => {
  test("drops bracketed notes, punctuation and extra spaces", () => {
    expect(normalise("Belt Squat (Make it squatty)")).toBe("belt squat");
    expect(normalise("Tempo Deadlift (0:0:3, soft touch)")).toBe("tempo deadlift");
    expect(normalise("Comp. Squat")).toBe("comp squat");
  });

  test("an unclosed bracket (cell cut short) drops the rest", () => {
    expect(normalise("Tempo Deadlift (0:0:3, soft tou")).toBe("tempo deadlift");
  });

  test("T-Bar / TBar become 't bar'", () => {
    expect(normalise("TBar Row")).toBe("t bar row");
    expect(normalise("T-Bar Row")).toBe("t bar row");
  });
});
