import { describe, expect, it } from "vitest";
import { CONFIDENT_GUESS, rankExercises } from "./classify";
import { LM, type ImagePoint, type Point3 } from "./geometry";
import type { PoseFrame } from "./signals";

const p = (x: number, y: number, z = 0): Point3 => ({ x, y, z });
const rad = (deg: number) => (deg * Math.PI) / 180;

/** Point at `length` from `from`, `deg` degrees from straight down, toward +z. */
const limb = (from: Point3, length: number, deg: number): Point3 =>
  p(from.x, from.y - length * Math.cos(rad(deg)), from.z + length * Math.sin(rad(deg)));

/** Interior angle a → b → c of `inner` degrees, continuing a segment that points `deg` from down. */
const bend = (joint: Point3, length: number, parentDeg: number, inner: number): Point3 =>
  limb(joint, length, parentDeg + 180 - inner);

interface Body {
  /** Interior hip angle: 180 standing, 90 seated. */
  hip: number;
  knee: number;
  elbow: number;
}

/** Side-on body, symmetric left and right, built from interior joint angles. */
function frame(t: number, body: Body): PoseFrame {
  const world: Point3[] = Array.from({ length: 33 }, () => p(0, 0));
  for (const [x, shoulder, elbow, wrist, hipI, knee, ankle, toe] of [
    [0.15, LM.leftShoulder, LM.leftElbow, LM.leftWrist, LM.leftHip, LM.leftKnee, LM.leftAnkle, LM.leftFootIndex],
    [-0.15, LM.rightShoulder, LM.rightElbow, LM.rightWrist, LM.rightHip, LM.rightKnee, LM.rightAnkle, LM.rightFootIndex],
  ] as const) {
    const hip = p(x, 0);
    const sh = p(x, 0.5);
    // Thigh direction from straight down follows the hip angle; the shin follows the knee.
    const thighDeg = 180 - body.hip;
    const kn = limb(hip, 0.45, thighDeg);
    const an = bend(kn, 0.45, thighDeg, body.knee);
    const el = limb(sh, 0.3, 0);
    world[shoulder] = sh;
    world[hipI] = hip;
    world[knee] = kn;
    world[ankle] = an;
    world[toe] = p(an.x, an.y, an.z + 0.18);
    world[elbow] = el;
    world[wrist] = bend(el, 0.27, 0, body.elbow);
  }
  const image: ImagePoint[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 1 }));
  image[LM.leftShoulder] = { ...image[LM.leftShoulder], y: 0.3 };
  image[LM.rightShoulder] = { ...image[LM.rightShoulder], y: 0.3 };
  image[LM.leftHip] = { ...image[LM.leftHip], y: 0.6 };
  image[LM.rightHip] = { ...image[LM.rightHip], y: 0.6 };
  return { t, world, image };
}

/** Five reps at 12 frames/s, easing one joint between `from` and `to`. */
function clip(base: Body, joint: keyof Body, from: number, to: number): PoseFrame[] {
  const frames: PoseFrame[] = [];
  for (let i = 0; i < 12 * 15; i++) {
    const phase = (1 - Math.cos((i / 36) * 2 * Math.PI)) / 2;
    frames.push(frame(i / 12, { ...base, [joint]: from + (to - from) * phase }));
  }
  return frames;
}

describe("rankExercises", () => {
  it("picks a standing curl over seated and leg movements", () => {
    const ranked = rankExercises(clip({ hip: 178, knee: 178, elbow: 160 }, "elbow", 160, 50), 9 / 16);
    expect(ranked[0].pattern).toBe("cable_curl");
    expect(ranked[0].score).toBeGreaterThanOrEqual(CONFIDENT_GUESS);
    const legExtension = ranked.find((g) => g.pattern === "leg_extension");
    expect(legExtension?.score).toBe(0);
  });

  it("picks a seated knee extension over standing squats", () => {
    const ranked = rankExercises(clip({ hip: 90, knee: 95, elbow: 150 }, "knee", 95, 170), 9 / 16);
    expect(ranked[0].pattern).toBe("leg_extension");
    const squat = ranked.find((g) => g.pattern === "barbell_squat");
    expect(squat!.score).toBeLessThan(ranked[0].score);
  });

  it("scores nothing for a clip with nobody in it", () => {
    const empty: PoseFrame[] = Array.from({ length: 30 }, (_, i) => ({ t: i / 12, world: null, image: null }));
    const ranked = rankExercises(empty, 1);
    expect(ranked.every((g) => g.score === 0)).toBe(true);
  });
});
