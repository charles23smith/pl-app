import { describe, expect, it } from "vitest";
import type { Category } from "../defaults.js";
import { buildPreview } from "./preview.js";

const tab = [
  ["Week 1", "Prescribed", "Weight", "RPE", "Notes"],
  ["Wednesday"],
  ["Comp Deadlift", "1x4@5"],
  ["Stiff Leg Deadlift", "2x5@6"],
  ["Comp Stance RDL", "2x8@7"],
  ["Hamstring Curls", "3x10@9"],
  ["Farmer Walk", "3x20@8"],
  [],
  ["Friday"],
  ["comp deadlift", "2x3@6"], // same exercise, different case: one entry
];

describe("buildPreview", () => {
  it("one entry per exercise, in first-seen order, with the keyword that decided it", () => {
    expect(buildPreview(tab, new Map()).exercises).toEqual([
      { name: "Comp Deadlift", category: "deadlift", matched: "deadlift", saved: false },
      { name: "Stiff Leg Deadlift", category: "accessory", matched: "stiff leg", saved: false },
      { name: "Comp Stance RDL", category: null, matched: "comp", saved: false }, // the user must choose
      { name: "Hamstring Curls", category: "accessory", matched: "curl", saved: false },
      { name: "Farmer Walk", category: "accessory", matched: null, saved: false }, // no keyword: default
    ]);
  });

  it("an exercise the user already has keeps its saved category (matched by name, any case)", () => {
    const saved = new Map<string, Category>([["farmer walk", "deadlift"], ["comp stance rdl", "squat"]]);
    const byName = Object.fromEntries(buildPreview(tab, saved).exercises.map((e) => [e.name, e]));
    expect(byName["Farmer Walk"]).toEqual({ name: "Farmer Walk", category: "deadlift", matched: null, saved: true });
    expect(byName["Comp Stance RDL"]).toMatchObject({ category: "squat", saved: true });
  });

  it("includes the parsed weeks and problems", () => {
    const preview = buildPreview(tab, new Map());
    expect(preview.weeks[0].days.map((d) => d.name)).toEqual(["Wednesday", "Friday"]);
    expect(preview.problems).toEqual([]);
  });
});
