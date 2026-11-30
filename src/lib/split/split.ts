import type { Muscle } from "@/lib/exercise/muscles";
import type { PatternId } from "@/lib/exercise/patterns";

export interface SplitExercise {
  name: string;
  muscles: readonly Muscle[];
  /** Working sets, when the plan fixes a number. A range is [min, max]. */
  sets?: number | readonly [number, number];
  note?: string;
  /** The 3D guide for this exercise. */
  guide: PatternId;
}

export interface SplitDay {
  id: "push" | "pull" | "legs";
  name: string;
  exercises: readonly SplitExercise[];
}

export const SPLIT: readonly SplitDay[] = [
  {
    id: "push",
    name: "Push",
    exercises: [
      { name: "Incline bench press", muscles: ["chest", "front_delts", "triceps"], guide: "incline_bench_press" },
      { name: "Incline dumbbell press", muscles: ["chest", "front_delts"], guide: "incline_dumbbell_press" },
      { name: "Cable chest fly", muscles: ["chest"], guide: "cable_fly" },
      { name: "Overhead triceps extension", muscles: ["triceps"], note: "Cable, rope", guide: "overhead_triceps_extension" },
      { name: "Lateral raises", muscles: ["side_delts"], sets: [5, 6], guide: "lateral_raise" },
      { name: "Triceps pushdown", muscles: ["triceps"], guide: "triceps_pushdown" },
    ],
  },
  {
    id: "pull",
    name: "Pull",
    exercises: [
      { name: "Lat pulldown", muscles: ["lats"], note: "3 grips: wide, close neutral, underhand", guide: "lat_pulldown" },
      { name: "Machine row", muscles: ["upper_back", "lats"], note: "Same station as the pulldown", guide: "seated_row" },
      { name: "Rope pulldown", muscles: ["lats"], note: "Straight arms", guide: "straight_arm_pulldown" },
      { name: "Reverse rear delt fly", muscles: ["rear_delts", "upper_back"], note: "Machine, facing the pad", guide: "reverse_pec_deck" },
    ],
  },
  {
    id: "legs",
    name: "Legs",
    exercises: [
      { name: "Seated hamstring curl", muscles: ["hamstrings"], sets: 5, guide: "seated_leg_curl" },
      { name: "Weighted squats", muscles: ["quads", "glutes"], guide: "barbell_squat" },
      { name: "Leg press", muscles: ["quads", "glutes"], sets: 5, guide: "leg_press" },
      { name: "Calf raises", muscles: ["calves"], note: "Bodyweight (60 kg)", guide: "calf_raise" },
      { name: "Machine shoulder press", muscles: ["front_delts", "side_delts", "triceps"], guide: "shoulder_press" },
      { name: "Leg extension", muscles: ["quads"], guide: "leg_extension" },
    ],
  },
];

export function formatSets(sets: SplitExercise["sets"]): string | null {
  if (sets === undefined) return null;
  if (typeof sets === "number") return `${sets} sets`;
  return `${sets[0]}–${sets[1]} sets`;
}
