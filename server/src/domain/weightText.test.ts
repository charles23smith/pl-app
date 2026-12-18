import { describe, expect, it } from "vitest";
import { isWeightText, weightOrText, weightTextsPerSet } from "./weightText.js";

describe("an accessory's weight as text (#84)", () => {
  it("is 1–60 characters, without \"/\"", () => {
    expect(isWeightText("1 100 plate and 2 hundreds")).toBe(true);
    expect(isWeightText("x".repeat(60))).toBe(true);
    expect(isWeightText("x".repeat(61))).toBe(false);
    expect(isWeightText("")).toBe(false);
    expect(isWeightText("stack 10/12")).toBe(false);
  });

  it("a sheet cell: one text for every set, or one part per set split on \"/\"", () => {
    expect(weightTextsPerSet(" 200 last set ", 3)).toEqual(["200 last set", "200 last set", "200 last set"]);
    expect(weightTextsPerSet("stack 10 / stack 12", 2)).toEqual(["stack 10", "stack 12"]);
    expect(weightTextsPerSet("stack 10/stack 12", 3)).toBeNull(); // which set is which?
    expect(weightTextsPerSet("stack 10//stack 12", 3)).toBeNull();
    expect(weightTextsPerSet("x".repeat(61), 1)).toBeNull();
  });

  it("a part that's a plain weight is a number, anything else stays text", () => {
    expect(weightOrText("40")).toEqual({ weight: 40, weightText: null });
    expect(weightOrText("42.5kg")).toEqual({ weight: 42.5, weightText: null });
    expect(weightOrText("stack 12")).toEqual({ weight: null, weightText: "stack 12" });
    expect(weightOrText("100 lbs")).toEqual({ weight: null, weightText: "100 lbs" }); // never converted
  });
});
