import { describe, expect, it } from "vitest";
import { isPatternId } from "@/lib/exercise/patterns";
import { formatSets, SPLIT } from "./split";

describe("split", () => {
  const exercises = SPLIT.flatMap((day) => day.exercises);

  it("has push, pull and legs, each with exercises", () => {
    expect(SPLIT.map((d) => d.id)).toEqual(["push", "pull", "legs"]);
    for (const day of SPLIT) expect(day.exercises.length).toBeGreaterThan(0);
  });

  it("gives every exercise a muscle and its own 3D guide", () => {
    for (const ex of exercises) {
      expect(ex.muscles.length).toBeGreaterThan(0);
      expect(isPatternId(ex.guide)).toBe(true);
    }
    expect(new Set(exercises.map((ex) => ex.guide)).size).toBe(exercises.length);
  });

  it("uses positive, ordered set counts", () => {
    for (const { sets } of exercises) {
      if (sets === undefined) continue;
      const [min, max] = typeof sets === "number" ? [sets, sets] : sets;
      expect(min).toBeGreaterThan(0);
      expect(max).toBeGreaterThanOrEqual(min);
    }
  });

  it("formats set counts", () => {
    expect(formatSets(undefined)).toBeNull();
    expect(formatSets(5)).toBe("5 sets");
    expect(formatSets([5, 6])).toBe("5–6 sets");
  });
});
