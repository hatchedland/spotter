import { PATTERN_LIST, type MovementPattern, type PatternId } from "@/lib/exercise/patterns";
import { analyseSet } from "./metrics";
import { median } from "./reps";
import { measureSignal, type PoseFrame } from "./signals";

export interface ExerciseGuess {
  pattern: PatternId;
  /** 0–1. Below `CONFIDENT_GUESS` the guess is only a hint. */
  score: number;
}

/** A guess at or above this score is good enough to use when the AI call is unavailable. */
export const CONFIDENT_GUESS = 0.45;

/** Interior hip angle (shoulder–hip–knee) the pattern's start and end poses imply. */
function expectedHipAngles(pattern: MovementPattern): [number, number] {
  const angle = (p: MovementPattern["start"]) => 180 - p.hipFlex - p.torsoPitch;
  return [angle(pattern.start), angle(pattern.end)];
}

function scorePattern(pattern: MovementPattern, frames: readonly PoseFrame[], aspectRatio: number, hip: number): number {
  const metrics = analyseSet(pattern.id, frames, aspectRatio);
  if (metrics.reps.length === 0) return 0;

  const { analysis } = pattern;
  const targetRange = Math.abs(analysis.end - analysis.start);
  const scale = metrics.signalUnit === "deg" ? 30 : 0.8;

  // Do the reps cover the movement's range, and do they start where this movement starts?
  const coverage = median(metrics.reps.map((r) => Math.min(1, Math.abs(r.peakValue - r.startValue) / targetRange)));
  const startError = median(metrics.reps.map((r) => Math.abs(r.startValue - analysis.start)));
  const startFit = Math.exp(-((startError / scale) ** 2));

  // Is the body in this movement's posture (seated, reclined, standing, hinged)?
  let postureFit = 0.5;
  if (Number.isFinite(hip)) {
    const [a, b] = expectedHipAngles(pattern);
    const tolerance = Math.max(25, Math.abs(a - b) / 2 + 15);
    postureFit = Math.exp(-(((hip - (a + b) / 2) / tolerance) ** 2));
  }

  const repFactor = Math.min(1, metrics.reps.length / 2);
  return coverage * startFit * postureFit * metrics.detectionRate * repFactor;
}

/**
 * Ranks every movement pattern against a tracked clip, best first. Runs on the device and costs
 * nothing, so it serves as the shortlist for the AI and as the fallback when the AI is unavailable.
 */
export function rankExercises(frames: readonly PoseFrame[], aspectRatio: number): ExerciseGuess[] {
  const hips = frames.map((f) => measureSignal(f, "hip").value).filter(Number.isFinite);
  const hip = hips.length ? median(hips) : Number.NaN;
  return PATTERN_LIST.map((p) => ({ pattern: p.id, score: scorePattern(p, frames, aspectRatio, hip) })).sort(
    (a, b) => b.score - a.score,
  );
}
