import "server-only";
import { google } from "@ai-sdk/google";
import { APICallError, generateText, NoObjectGeneratedError, Output } from "ai";
import { PATTERN_LIST, getPattern } from "@/lib/exercise/patterns";
import {
  exerciseIdentificationSchema,
  identificationSchema,
  reviewSchema,
  type ExerciseIdentification,
  type ExerciseIdentifyRequest,
  type Identification,
  type ReviewRequest,
  type Review,
} from "@/lib/schemas";

/**
 * Vision-capable Gemini model, called directly. The provider reads GOOGLE_GENERATIVE_AI_API_KEY
 * from the server environment; this module is server-only, so the key never reaches the browser.
 */
const VISION_MODEL = google(process.env.VISION_MODEL ?? "gemini-3.8-flash");
const TIMEOUT_MS = 45_000;

export class AiFailure extends Error {
  constructor(
    readonly kind: "unavailable" | "bad_output",
    message: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = "AiFailure";
  }
}

function toAiFailure(error: unknown): AiFailure {
  if (NoObjectGeneratedError.isInstance(error)) {
    return new AiFailure("bad_output", "Model returned output that did not match the schema.", { cause: error });
  }
  if (APICallError.isInstance(error)) {
    return new AiFailure("unavailable", `AI provider call failed (${error.statusCode ?? "no status"}).`, { cause: error });
  }
  return new AiFailure("unavailable", "AI request failed.", { cause: error });
}

const PATTERN_GUIDE = PATTERN_LIST.map(
  (p) => `- ${p.id}: ${p.name} (also called ${p.aliases.join(", ")}). ${p.summary}`,
).join("\n");

const IDENTIFY_INSTRUCTIONS = `You identify gym equipment from photos for people who have never used it.
Map the equipment to the closest movement pattern from this list:
${PATTERN_GUIDE}

Rules:
- If the photo does not show gym equipment, set isGymEquipment to false and pattern to "unsupported".
- Free weights count. A barbell on an incline bench is incline_bench_press, a squat rack with a barbell is barbell_squat, dumbbells by an incline bench are incline_dumbbell_press, and loose dumbbells are lateral_raise with the other dumbbell patterns in alternatives.
- A high pulley with a rope attachment is straight_arm_pulldown, with triceps_pushdown and overhead_triceps_extension in alternatives.
- If it is gym equipment but no pattern fits (cardio machines, plate racks, mats), use "unsupported" and still name the equipment.
- Multi-station machines: pick the station most prominent in the photo, and list the others in alternatives.
- machineNotes must describe what is visible on this specific equipment (pin positions, levers, seat height markings, pad positions, bench angle, weight markings). Never invent features you cannot see. Return an empty list if nothing machine-specific is visible.
- Use plain language a beginner understands. No jargon without explanation.`;

export async function identifyMachine(imageDataUrl: string): Promise<Identification> {
  try {
    const { output } = await generateText({
      model: VISION_MODEL,
      instructions: IDENTIFY_INSTRUCTIONS,
      output: Output.object({ schema: identificationSchema }),
      timeout: TIMEOUT_MS,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: "Identify this machine." },
            { type: "file", mediaType: "image", data: imageDataUrl },
          ],
        },
      ],
    });
    return output;
  } catch (error) {
    throw toAiFailure(error);
  }
}

const EXERCISE_GUIDE = PATTERN_LIST.map((p) => {
  const variations = p.variations?.length
    ? ` Variations: ${p.variations.map((v) => `${v.id} (${v.name}: ${v.how})`).join("; ")}.`
    : "";
  return `- ${p.id}: ${p.name} (also called ${p.aliases.join(", ")}). ${p.summary}${variations}`;
}).join("\n");

const EXERCISE_INSTRUCTIONS = `You identify which exercise a person is doing from still frames of one set filmed in a gym.
The frames come from early, middle and late in the set, so together they show the movement.
Choose from this list:
${EXERCISE_GUIDE}

Rules:
- Judge from the body's movement between frames and the equipment in use (bar, handles, rope, dumbbells, bench angle, seat, pads).
- If the exercise lists variations, set variation to the matching variation id; otherwise null.
- If no exercise in the list matches, use "unsupported".
- The candidates in the request come from simple on-device measurements. Treat them as hints, not answers.
- Use "high" confidence only when the equipment and movement are both clearly visible.`;

export async function identifyExercise({ frames, candidates }: ExerciseIdentifyRequest): Promise<ExerciseIdentification> {
  try {
    const { output } = await generateText({
      model: VISION_MODEL,
      instructions: EXERCISE_INSTRUCTIONS,
      output: Output.object({ schema: exerciseIdentificationSchema }),
      timeout: TIMEOUT_MS,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: `Which exercise is this? On-device candidates: ${candidates.join(", ") || "none"}.` },
            ...frames.map((image) => ({ type: "file" as const, mediaType: "image", data: image })),
          ],
        },
      ],
    });
    // Drop a variation the pattern doesn't have rather than passing an unknown id on.
    if (output.pattern !== "unsupported" && output.variation !== null) {
      const known = getPattern(output.pattern).variations?.some((v) => v.id === output.variation);
      if (!known) return { ...output, variation: null };
    }
    return output;
  } catch (error) {
    throw toAiFailure(error);
  }
}

const REVIEW_INSTRUCTIONS = `You are a certified strength coach reviewing one set filmed in a commercial gym.
You receive measured joint data from pose tracking plus up to four still frames with the tracked skeleton drawn on them.

Rules:
- The measurements are the ground truth for range of motion, tempo and rep count. Use the frames for what numbers cannot show: posture, grip, seat setup, joint alignment.
- Only report problems you can support with the numbers or clearly see in a frame. If the footage is unclear, say so with verdict "unclear" and explain how to film it better.
- Use "unsafe" only for form likely to cause injury (for example, loaded spinal rounding, knees collapsing under heavy load, hyperextending a locked joint).
- Order fixes by importance. Give at most four. Each "how" must be a single cue the lifter can use on the next set.
- Speak directly to the lifter as "you". Plain words, no anatomy jargon without explanation. No medical diagnosis.`;

export async function reviewForm({ metrics, frames }: ReviewRequest): Promise<Review> {
  const pattern = getPattern(metrics.pattern);
  const context = {
    exercise: pattern.name,
    goodRep: {
      lift: pattern.lift,
      lower: pattern.lower,
      cues: pattern.cues,
      commonMistakes: pattern.mistakes,
    },
    measured: metrics,
    notes: {
      signal: `${metrics.signal} (${metrics.signalUnit === "deg" ? "interior joint angle, 180 = straight" : "wrist distance ÷ shoulder width"})`,
      target: `A full rep moves from about ${metrics.targetStart} to about ${metrics.targetEnd}.`,
      flagsAreAutomatic: "Flags come from simple thresholds; confirm them against the frames before reporting.",
    },
  };

  try {
    const { output } = await generateText({
      model: VISION_MODEL,
      instructions: REVIEW_INSTRUCTIONS,
      output: Output.object({ schema: reviewSchema }),
      timeout: TIMEOUT_MS,
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: JSON.stringify(context) },
            ...frames.flatMap((frame) => [
              { type: "text" as const, text: `Frame: ${frame.label} at ${frame.timeSec.toFixed(1)} s` },
              { type: "file" as const, mediaType: "image", data: frame.image },
            ]),
          ],
        },
      ],
    });
    return output;
  } catch (error) {
    throw toAiFailure(error);
  }
}
