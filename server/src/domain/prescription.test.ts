import { describe, expect, it } from "vitest";
import { backdownPct, loggedRpeRange, parseLoad, parseLoggedRpe, parseLoggedWeights, parsePrescription, parseSetsReps } from "./prescription.js";

// Every prescription form in the coach's real sheet (#44).
describe("parsePrescription", () => {
  it.each([
    ["3x10@9", 3, 10, 10, 9, 9, "9"],
    ["1x4@5", 1, 4, 4, 5, 5, "5"],
    ["3x4@5-6", 3, 4, 4, 5, 6, "5-6"],
    ["3x8@7-8", 3, 8, 8, 7, 8, "7-8"],
    ["1x6@6-6.5", 1, 6, 6, 6, 6.5, "6-6.5"],
    ["2x8-10@9", 2, 8, 10, 9, 9, "9"],
    ["2x4@-14%", 2, 4, 4, null, null, "-14%"],
    ["2x7@-10% of rep set", 2, 7, 7, null, null, "-10% of rep set"],
    ["1x6@-12.5% of rep set", 1, 6, 6, null, null, "-12.5% of rep set"],
    ["1x1@+10-15kg of top", 1, 1, 1, null, null, "+10-15kg of top"],
    ["1x1@10kg more than top", 1, 1, 1, null, null, "10kg more than top"],
    ["1x1@115-127.5kg", 1, 1, 1, null, null, "115-127.5kg"],
    ["2x4@155kg-185", 2, 4, 4, null, null, "155kg-185"],
    ["1x4-5@120kg", 1, 4, 5, null, null, "120kg"],
    ["1x3@170kg", 1, 3, 3, null, null, "170kg"],
    ["1x1@go up", 1, 1, 1, null, null, "go up"],
    ["1x1@same weight as top", 1, 1, 1, null, null, "same weight as top"],
    ["3x12@9", 3, 12, 12, 9, 9, "9"],
  ])("%s", (text, sets, repsMin, repsMax, rpeMin, rpeMax, intensity) => {
    expect(parsePrescription(text)).toEqual({ sets, repsMin, repsMax, rpeMin, rpeMax, intensity });
  });

  it("tolerates spaces, a capital X, ×, and no @", () => {
    expect(parsePrescription(" 3 X 10 @ 9 ")).toMatchObject({ sets: 3, repsMin: 10, rpeMin: 9 });
    expect(parsePrescription("3×10@9")).toMatchObject({ sets: 3, repsMin: 10 });
    expect(parsePrescription("3x10")).toEqual({ sets: 3, repsMin: 10, repsMax: 10, rpeMin: null, rpeMax: null, intensity: null });
  });

  it("an RPE outside 1–10 is not an RPE", () => {
    expect(parsePrescription("3x10@12")).toMatchObject({ rpeMin: null, intensity: "12" });
    expect(parsePrescription("3x10@6-5")).toMatchObject({ rpeMin: null, intensity: "6-5" }); // backwards range
  });

  it.each(["", "Rest", "2x?@6", "x10@9", "3x@9", "0x5@8", "3x10-8@9", "25x5@8", "AMRAP@9"])(
    "%j isn't a prescription",
    (text) => {
      expect(parsePrescription(text)).toBeNull();
    },
  );
});

describe("parseLoggedWeights", () => {
  const values = (...v: (number | null)[]) => ({ kind: "values", values: v });

  it.each([
    ["240", 1, values(240)],
    ["227.5", 2, values(227.5, 227.5)],
    ["225/245/245", 3, values(225, 245, 245)],
    ["212-225-225", 3, values(212, 225, 225)],
    ["190/190", 2, values(190, 190)],
    ["150 / 170 / 180", 3, values(150, 170, 180)],
    ["130 all sets", 3, values(130, 130, 130)],
    ["120kg", 2, values(120, 120)],
    ["59/53/53 (kg)", 3, values(59, 53, 53)],
    ["", 2, values(null, null)],
  ])("%j for %i sets", (text, sets, expected) => {
    expect(parseLoggedWeights(text, sets)).toEqual(expected);
  });

  it.each([
    ["3 plates 25 10 5", 3],
    ["4 plates", 3],
    ["3plates/ 3plates + 25", 2],
    ["8/8/2007", 3], // a date Google made out of "8/8/7": 2007 kg isn't a weight
    ["190/190", 3], // two numbers for three sets: which set got which?
    ["100/110/120", 2],
    ["225 lb", 1], // never converted silently
    ["101.3", 1], // not a 0.5 kg step
  ])("%j for %i sets is unreadable", (text, sets) => {
    expect(parseLoggedWeights(text, sets)).toEqual({ kind: "unreadable" });
  });

  it.each(["N/A", "n/a", "skip", "skipped", "-", "x"])("%j means the row was skipped", (text) => {
    expect(parseLoggedWeights(text, 2)).toEqual({ kind: "skipped" });
  });
});

describe("loggedRpeRange (#63)", () => {
  it("one range for the row, kept as written", () => {
    expect(loggedRpeRange("7-8")).toEqual([7, 8]);
    expect(loggedRpeRange("6 - 6.5")).toEqual([6, 6.5]);
    expect(loggedRpeRange("7–8")).toEqual([7, 8]);
    expect(loggedRpeRange("7-8 (felt easy)")).toEqual([7, 8]);
  });
  it("anything else: not a range", () => {
    for (const text of ["8", "8-8", "8-7", "7/8", "6/7/7", "7-11", "7.3-8", "", "N/A"]) expect(loggedRpeRange(text), text).toBeNull();
  });
});

describe("parseLoggedRpe", () => {
  it("one number → every set", () => {
    expect(parseLoggedRpe("6", 3)).toEqual({ kind: "values", values: [6, 6, 6] });
  });

  it("a range → the higher end for every set", () => {
    expect(parseLoggedRpe("6-6.5", 2)).toEqual({ kind: "values", values: [6.5, 6.5] });
    expect(parseLoggedRpe("5 - 6", 1)).toEqual({ kind: "values", values: [6] });
  });

  it("one per set", () => {
    expect(parseLoggedRpe("6/7/7", 3)).toEqual({ kind: "values", values: [6, 7, 7] });
  });

  it.each(["13/12/11", "6/7", "11", "6.3", "felt easy"])("%j for 3 sets is unreadable", (text) => {
    expect(parseLoggedRpe(text, 3)).toEqual({ kind: "unreadable" });
  });

  it("N/A means skipped, empty means nothing logged", () => {
    expect(parseLoggedRpe("N/A", 1)).toEqual({ kind: "skipped" });
    expect(parseLoggedRpe("", 2)).toEqual({ kind: "values", values: [null, null] });
  });
});

describe("backdownPct (#66)", () => {
  it.each([
    ["2x4@-14%", [14, 14]],
    ["1x6@-12.5% of rep set", [12.5, 12.5]],
    ["2x7@-10% of rep set", [10, 10]],
    ["2x6@-12-14%", [12, 14]],
    ["2x6@-12%-14%", [12, 14]],
    ["3x5@12% less", [12, 12]],
    ["3x5@10-15% lighter", [10, 15]],
    ["3x5@−12%", [12, 12]],
  ])("%j → %j", (text, expected) => {
    expect(backdownPct(text)).toEqual(expected);
  });

  it.each(["3x5@8", "3x5@7-8", "3x5@+5%", "1x1@10kg more than top", "2x4@+10-15kg of top", "3x5@12%", "3x5@-14-12%", "3x5@-0%", "Heavy single", "3x5"])(
    "%j isn't a backdown",
    (text) => {
      expect(backdownPct(text)).toBeNull();
    },
  );

  it("nothing without a prescription", () => {
    expect(backdownPct(null)).toBeNull();
  });
});

describe("parseSetsReps: a stacked tab's Sets x Reps cell (#64)", () => {
  const reps = (text: string) => parseSetsReps(text)?.map((s) => (s.repsMin === null ? "max" : s.repsMin === s.repsMax ? s.repsMin : `${s.repsMin}-${s.repsMax}`));
  it("one target per set", () => {
    expect(reps("3x6")).toEqual([6, 6, 6]);
    expect(reps("1x10-12")).toEqual(["10-12"]);
    expect(reps("2 X 8")).toEqual([8, 8]);
    expect(reps("2x12 each arm")).toEqual([12, 12]);
  });
  it('parts joined by "," or "+", and AMRAP', () => {
    expect(reps("3x15, 1XAMRAP")).toEqual([15, 15, 15, "max"]);
    expect(reps("1x5 + 2x3")).toEqual([5, 3, 3]);
  });
  it("null when it isn't sets×reps", () => {
    for (const text of ["", "three sets", "3x", "0x5", "3x0", "3x12-10", "21x5", "3x5@8"]) expect(parseSetsReps(text), text).toBeNull();
  });
});

describe("parseLoad: a stacked tab's Weight in KG cell (#64)", () => {
  it("an RPE, as written", () => {
    expect(parseLoad("RPE 6")).toEqual({ rpeMin: 6, rpeMax: 6, weight: null });
    expect(parseLoad("RPE 4-5")).toEqual({ rpeMin: 4, rpeMax: 5, weight: null });
    expect(parseLoad(".RPE 7")).toMatchObject({ rpeMin: 7 });
    expect(parseLoad("Buildup to RPE 8")).toMatchObject({ rpeMin: 8 });
  });
  it("a weight in kg", () => {
    expect(parseLoad("110kg")).toEqual({ rpeMin: null, rpeMax: null, weight: 110 });
    expect(parseLoad("107.5kg Week 3 loads")).toMatchObject({ weight: 107.5 });
    expect(parseLoad("115")).toMatchObject({ weight: 115 });
  });
  it("nothing from pounds or other text", () => {
    expect(parseLoad("10lbs DB")).toEqual({ rpeMin: null, rpeMax: null, weight: null });
    expect(parseLoad("light")).toEqual({ rpeMin: null, rpeMax: null, weight: null });
    expect(parseLoad("")).toEqual({ rpeMin: null, rpeMax: null, weight: null });
  });
});
