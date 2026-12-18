import { describe, expect, it } from "vitest";
import { WEEKDAYS, weekdayFromWord } from "./weekdays.js";

describe("weekdayFromWord (#64)", () => {
  it("reads a day from its first three letters, typos after them included", () => {
    expect(["Monday", "tueaday", "WED", "Thurs", "fri"].map((w) => WEEKDAYS[weekdayFromWord(w)!])).toEqual([
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
    ]);
  });
  it("null for anything else", () => {
    expect(weekdayFromWord("")).toBeNull();
    expect(weekdayFromWord("Upper")).toBeNull();
  });
});
