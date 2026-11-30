"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { Button, buttonClass } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { CONFIDENT_GUESS, rankExercises } from "@/lib/analysis/classify";
import { pickKeyframes } from "@/lib/analysis/keyframes";
import { analyseSet } from "@/lib/analysis/metrics";
import { signalLandmarks } from "@/lib/analysis/signals";
import { ApiRequestError, identifyExercise, requestFormReview } from "@/lib/client/api";
import { ClipError, MAX_CLIP_SECONDS, trackClip, type TrackedClip } from "@/lib/client/pose-tracker";
import { getPattern, isPatternId, PATTERN_LIST, type PatternId } from "@/lib/exercise/patterns";
import type { Review, SetMetrics } from "@/lib/schemas";
import { FormResults } from "./form-results";

export type ReviewState =
  | { status: "loading" }
  | { status: "done"; review: Review }
  | { status: "error"; message: string };

/** Which exercise the set is, and how we know. */
interface Detection {
  pattern: PatternId;
  variation: string | null;
  source: "ai" | "guess" | "chosen";
}

type FlowState =
  | { status: "idle" }
  | { status: "tracking"; stage: "model" | "tracking" | "detecting"; progress: number }
  | { status: "choose"; clip: TrackedClip }
  | { status: "results"; clip: TrackedClip; detection: Detection; metrics: SetMetrics; review: ReviewState }
  | { status: "error"; message: string };

/** Where in the clip to take the frames the AI uses to name the exercise. */
const DETECTION_POINTS = [0.25, 0.5, 0.75] as const;

const STAGE_COPY = {
  model: "Loading the movement tracker…",
  tracking: "Tracking your movement…",
  detecting: "Working out which exercise this is…",
} as const;

export function FormCheckFlow() {
  const params = useSearchParams();
  const initial = params.get("exercise");
  const [exercise, setExercise] = useState<PatternId | "">(initial && isPatternId(initial) ? initial : "");
  const [state, setState] = useState<FlowState>({ status: "idle" });
  const abort = useRef<AbortController | null>(null);
  const clipRef = useRef<TrackedClip | null>(null);
  const selectId = useId();
  const chooseId = useId();
  const inputId = useId();

  useEffect(
    () => () => {
      abort.current?.abort();
      clipRef.current?.dispose();
    },
    [],
  );

  function reset() {
    abort.current?.abort();
    clipRef.current?.dispose();
    clipRef.current = null;
    setState({ status: "idle" });
  }

  /** Starts a fresh piece of async work, cancelling whatever was running. */
  function restart(): AbortController {
    abort.current?.abort();
    const controller = new AbortController();
    abort.current = controller;
    return controller;
  }

  async function onVideo(file: File | undefined) {
    if (!file) return;
    reset();
    const controller = restart();

    let clip: TrackedClip;
    try {
      setState({ status: "tracking", stage: "model", progress: 0 });
      clip = await trackClip(
        file,
        (progress, stage) => setState({ status: "tracking", stage, progress }),
        controller.signal,
      );
    } catch (error) {
      if (controller.signal.aborted) return;
      console.error("[form-check] tracking failed", error);
      const message =
        error instanceof ClipError
          ? error.message
          : "We couldn't load the movement tracker. Check your connection and try again.";
      setState({ status: "error", message });
      return;
    }
    clipRef.current = clip;

    const detection = exercise
      ? ({ pattern: exercise, variation: null, source: "chosen" } as const)
      : await detect(clip, controller.signal);
    if (controller.signal.aborted) return;
    if (!detection) {
      setState({ status: "choose", clip });
      return;
    }
    await analyse(clip, detection, controller.signal);
  }

  /** Names the exercise: the AI first, then the on-device ranking, otherwise null (ask the lifter). */
  async function detect(clip: TrackedClip, signal: AbortSignal): Promise<Detection | null> {
    setState({ status: "tracking", stage: "detecting", progress: 1 });
    const guesses = rankExercises(clip.frames, clip.aspectRatio);
    const best = guesses[0];
    const fallback: Detection | null =
      best && best.score >= CONFIDENT_GUESS ? { pattern: best.pattern, variation: null, source: "guess" } : null;

    try {
      const frames = [];
      for (const at of DETECTION_POINTS) frames.push(await clip.snapshot(clip.duration * at, []));
      const candidates = guesses.filter((g) => g.score > 0).slice(0, 3).map((g) => g.pattern);
      const result = await identifyExercise({ frames, candidates }, signal);
      if (result.pattern !== "unsupported") return { pattern: result.pattern, variation: result.variation, source: "ai" };
    } catch (error) {
      if (signal.aborted) return null;
      console.warn("[form-check] exercise detection unavailable, using on-device guess", error);
    }
    return fallback;
  }

  async function analyse(clip: TrackedClip, detection: Detection, signal: AbortSignal) {
    const pattern = getPattern(detection.pattern);
    const metrics = analyseSet(detection.pattern, clip.frames, clip.aspectRatio);
    setState({ status: "results", clip, detection, metrics, review: { status: "loading" } });

    try {
      const highlight = signalLandmarks(pattern.analysis.signal);
      const frames = [];
      for (const k of pickKeyframes(metrics)) {
        frames.push({ ...k, image: await clip.snapshot(k.timeSec, highlight) });
      }
      const review = await requestFormReview({ metrics, frames }, signal);
      setState({ status: "results", clip, detection, metrics, review: { status: "done", review } });
    } catch (error) {
      if (signal.aborted) return;
      const message = error instanceof ApiRequestError ? error.message : "Coaching feedback is unavailable right now.";
      setState({ status: "results", clip, detection, metrics, review: { status: "error", message } });
    }
  }

  /** Re-measures the clip that's already tracked as a different exercise. */
  function changeExercise(clip: TrackedClip, id: string) {
    if (!isPatternId(id)) return;
    const controller = restart();
    void analyse(clip, { pattern: id, variation: null, source: "chosen" }, controller.signal);
  }

  const chosen = exercise ? getPattern(exercise) : null;

  return (
    <div className="grid gap-8">
      <input
        id={inputId}
        type="file"
        accept="video/*"
        capture="environment"
        className="sr-only"
        onChange={(e) => {
          void onVideo(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      {state.status === "idle" || state.status === "error" ? (
        <div className="grid gap-6 rounded-panel bg-surface p-5 sm:p-8">
          <div className="grid gap-2">
            <label htmlFor={selectId} className="font-semibold">
              Exercise
            </label>
            <select
              id={selectId}
              value={exercise}
              onChange={(e) => setExercise(isPatternId(e.target.value) ? e.target.value : "")}
              className="min-h-12 rounded-control border border-ink/20 bg-surface px-3"
            >
              <option value="">Detect it for me</option>
              {PATTERN_LIST.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <p className="text-small text-steel">
              {chosen ? "Spotter will measure this exercise." : "Spotter works out the exercise from your video. You can change it after."}
            </p>
          </div>

          <div className="grid gap-2">
            <h2 className="font-display text-h3 font-bold">How to film it</h2>
            <ul className="grid list-disc gap-1 pl-5">
              <li>{chosen ? chosen.analysis.cameraTip : "Film from the side with your whole body and the equipment in frame."}</li>
              <li>Prop your phone up rather than asking someone to hold it.</li>
              <li>Record one set of 3 to 10 reps, up to {MAX_CLIP_SECONDS} seconds.</li>
            </ul>
          </div>

          {state.status === "error" ? (
            <Notice tone="error" title="We couldn't analyse that clip">
              <p>{state.message}</p>
            </Notice>
          ) : null}

          <div>
            <label htmlFor={inputId} className={buttonClass("primary", "cursor-pointer")}>
              Record or upload a set
            </label>
          </div>

          <p className="text-small text-steel">
            Your video stays on this device. Spotter tracks your movement in the browser and only sends a few still
            frames and the joint measurements, to name the exercise and coach you.
          </p>
        </div>
      ) : null}

      {state.status === "tracking" ? (
        <div className="grid gap-3 rounded-panel bg-surface p-5 sm:p-8">
          <p role="status" className="font-semibold">
            {STAGE_COPY[state.stage]}
          </p>
          <progress
            className="h-2 w-full overflow-hidden rounded-full accent-plate"
            max={1}
            value={state.stage === "tracking" ? state.progress : undefined}
            aria-label="Analysis progress"
          />
          <div>
            <Button variant="quiet" onClick={reset}>
              Cancel
            </Button>
          </div>
        </div>
      ) : null}

      {state.status === "choose" ? (
        <div className="grid gap-4 rounded-panel bg-surface p-5 sm:p-8">
          <Notice tone="info" title="Which exercise is this?">
            <p>We couldn&apos;t tell from the video. Pick it below and we&apos;ll measure the set you just filmed.</p>
          </Notice>
          <label htmlFor={chooseId} className="sr-only">
            Exercise
          </label>
          <select
            id={chooseId}
            defaultValue=""
            onChange={(e) => changeExercise(state.clip, e.target.value)}
            className="min-h-12 rounded-control border border-ink/20 bg-surface px-3"
          >
            <option value="" disabled>
              Choose an exercise
            </option>
            {PATTERN_LIST.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <div>
            <Button variant="quiet" onClick={reset}>
              Start over
            </Button>
          </div>
        </div>
      ) : null}

      {state.status === "results" ? (
        <>
          <DetectedExercise
            detection={state.detection}
            onChange={(id) => changeExercise(state.clip, id)}
          />
          <FormResults
            key={state.detection.pattern}
            pattern={getPattern(state.detection.pattern)}
            clip={state.clip}
            metrics={state.metrics}
            review={state.review}
            onRetry={reset}
          />
        </>
      ) : null}
    </div>
  );
}

const SOURCE_LABEL: Record<Detection["source"], string> = {
  ai: "Looks like",
  guess: "Best guess",
  chosen: "Exercise",
};

function DetectedExercise({ detection, onChange }: { detection: Detection; onChange: (id: string) => void }) {
  const selectId = useId();
  const pattern = getPattern(detection.pattern);
  const variation = pattern.variations?.find((v) => v.id === detection.variation);

  return (
    <div className="grid gap-3 rounded-panel bg-surface p-4 sm:grid-cols-[1fr_auto] sm:items-center sm:p-5">
      <div aria-live="polite">
        <p className="text-small font-medium text-steel">{SOURCE_LABEL[detection.source]}</p>
        <p className="font-display text-h2 leading-tight font-bold">
          {pattern.name}
          {variation ? <span className="text-steel"> · {variation.name.toLowerCase()}</span> : null}
        </p>
        {detection.source === "guess" ? (
          <p className="mt-1 text-small text-steel">
            Detection was unavailable, so this comes from your movement alone. Check it&apos;s right.
          </p>
        ) : null}
      </div>
      <div className="grid gap-1">
        <label htmlFor={selectId} className="text-small font-medium">
          Not right? Change it
        </label>
        <select
          id={selectId}
          value={detection.pattern}
          onChange={(e) => onChange(e.target.value)}
          className="min-h-11 rounded-control border border-ink/20 bg-surface px-3"
        >
          {PATTERN_LIST.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
