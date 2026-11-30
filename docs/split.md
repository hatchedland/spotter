# My split

A page at `/split` that lays out the push / pull / legs split the owner trains, replacing the
`/machines` catalogue page.

## Problem

The Machines page lists every 3D guide as a flat grid. It is not how the owner trains, so it is
not useful between sets. The owner wants their own split written down in the app instead, with
the machine catalogue gone.

## Plan

1. Hold the split as typed data in `src/lib/split/split.ts`: days → exercises, each with a name,
   primary muscles, an optional set count, an optional note, and an optional `PatternId` when a
   3D guide exists for it.
2. Add `src/app/split/page.tsx`: one panel per day, exercises in training order, set counts and
   notes where the owner gave them, and a "3D guide" link when the exercise has one.
3. Remove `src/app/machines/page.tsx` and the "Machines" nav item; add "My split" to the nav.
4. Keep the per-exercise guides at `/machines/[pattern]` (scan results and the split link to them).
   Their back link goes to `/split`.
5. Scan fallbacks that pointed at the machine list ("Choose from the list", "Browse machines")
   are removed, since the list no longer exists.

### The split

| Day | Exercise | Sets / note | 3D guide |
| --- | --- | --- | --- |
| Push | Incline bench press | | |
| Push | Incline dumbbell press | | |
| Push | Cable chest fly | | `cable_fly` |
| Push | Overhead triceps extension | | |
| Push | Lateral raises | 5–6 sets | |
| Push | Triceps pushdown | | `triceps_pushdown` |
| Pull | Lat pulldown | 3 grips: wide, close neutral, underhand | `lat_pulldown` |
| Pull | Machine row | Same station as the pulldown | `seated_row` |
| Pull | Rope pulldown | | |
| Pull | Reverse rear delt fly | Machine, facing the pad | |
| Legs | Seated hamstring curl | 5 sets | `seated_leg_curl` |
| Legs | Weighted squats | | |
| Legs | Leg press | 5 sets | `leg_press` |
| Legs | Calf raises | Bodyweight (60 kg) | |
| Legs | Dumbbell overhead press | | |
| Legs | Leg extension | | `leg_extension` |

## How we'll check it

- Unit test: every exercise has at least one muscle, every guide id is a real pattern, set counts
  are positive.
- `npm run typecheck && npm run lint && npm test` pass; `next build` prerenders `/split` and no
  longer has `/machines`.
- `/split` renders all three days; guide links open the right 3D guide.

## Result

- `/split` added (`src/app/split/page.tsx`), data in `src/lib/split/split.ts`, tested in
  `src/lib/split/split.test.ts`. Nav item "Machines" is now "My split".
- `/machines` list removed. The guides at `/machines/[pattern]` stay; their back link goes to `/split`.
- Scan: the "Choose from the list" / "Browse machines" fallbacks are gone, and the 503 message from
  `POST /api/v1/machines/identify` no longer points at the list.
- `npm run typecheck && npm run lint && npm test` pass (63 tests).
- `next build` was not verified: the machine ran out of disk space mid-build.

**Open.** "Rope pulldown" on pull day is assumed to be the straight-arm rope pulldown for lats;
change `muscles` in `split.ts` if it is meant as a triceps rope pushdown.

## Changes

### 2026-11-30: 3D guides for every exercise in the split

**Problem.** Only 7 of the 16 exercises in the split have a 3D guide. The 3D scene can only draw
machine parts (seats, cables, pads, Smith rails), so free-weight lifts were never modelled, and the
scan model is told to call free weights "unsupported". The figure also has no ankle joint, so a
calf raise cannot be shown.

**Plan.**
1. **Pose model**: add `ankleFlex` (degrees of plantarflexion; heel up) to `Pose`. Apply it on top
   of the flat-foot correction in both bodies (`body.ts`, `procedural-body.tsx`). `groundedPelvis`
   pivots the foot on the ball of the foot, so the whole body rises on a heel raise.
2. **Scene**: extend `SceneProps` with
   - `implement: "none" | "barbell" | "dumbbells" | "dumbbell"`: a barbell with plates on the bar
     between the hands, a dumbbell pinned in each hand, or one dumbbell held in both hands;
   - `grip: "rope"`: two rope ends from the hands to a knot on the cable;
   - `seat.chestPad`: a pad in front of the chest for machines you face;
   - a bench frame under any seat with a backrest, so free-weight benches look like benches.
3. **Nine new patterns** in `src/lib/exercise/patterns.ts`, each with poses, tempo, setup, cues,
   mistakes and form-check settings:

   | id | Exercise | Implement | Form-check signal |
   | --- | --- | --- | --- |
   | `incline_bench_press` | Incline barbell bench press | barbell, incline bench | elbow |
   | `incline_dumbbell_press` | Incline dumbbell press | dumbbells, incline bench | elbow |
   | `overhead_triceps_extension` | Overhead triceps extension | one dumbbell, both hands | elbow |
   | `lateral_raise` | Dumbbell lateral raise | dumbbells | shoulder |
   | `straight_arm_pulldown` | Rope straight-arm pulldown | rope, high cable | shoulder |
   | `reverse_pec_deck` | Reverse pec deck (rear delt fly) | machine, chest pad | wrist gap |
   | `barbell_squat` | Barbell back squat | barbell | knee |
   | `calf_raise` | Standing calf raise | bodyweight | ankle (new) |
   | `dumbbell_shoulder_press` | Seated dumbbell shoulder press | dumbbells, upright bench | elbow |

4. **Form check**: add an `ankle` signal (knee → ankle → toe landmarks) in
   `src/lib/analysis/signals.ts`.
5. **Scan**: free weights are no longer "unsupported". The identify prompt maps barbells,
   dumbbells and benches to the new patterns.
6. **Split**: every exercise links to its guide.

**How we'll check it.**
- Unit tests: `groundedPelvis` raises the hips on a heel raise; the ankle signal measures the
  ankle angle; every pattern's poses and analysis ranges stay valid (existing pattern tests run
  over the new ones); every split exercise has a guide.
- `npm run typecheck && npm run lint && npm test` pass.
- Visual: open each new guide in the browser and check the figure, implement and bench line up
  at the start, middle and end of the rep, from the front and the side.

**Result.**
- Built as planned, with these changes along the way:
  - Barbell poses keep the grip width roughly fixed: linear angle blending let the hands drift
    along the bar, so the press uses an elbows-out path (hands slide at most ~7 cm). Plates are
    drawn at 16 cm radius rather than 22.5 cm, because full-size plates hid the bar path in the
    side view.
  - The incline press start was lowered ~8 cm after the visual check showed the bar at chin height.
  - The single upright dumbbell (`implement: "dumbbell"`) and the bench frame were dropped. The
    overhead extension became a cable rope exercise (see the next entry), so nothing needed them.
  - `dumbbell_shoulder_press` was built and then removed at the owner's request (next entry).
- Poses were checked numerically with a forward-kinematics script over `alignedRotations`, then
  in the browser: incline bench and dumbbell press, lateral raise, cable overhead extension,
  straight-arm pulldown, reverse pec deck and squat (front view at the start) look right.
  **Not yet checked on screen:** the calf raise, and the squat at the bottom.
- `npm run typecheck && npm run lint && npm test` pass.

### 2026-11-30: Lat pulldown grip variations; owner's exercise choices

**Problem.** The split does the lat pulldown with three grips, but the guide shows only one. The
owner also does the overhead triceps extension on a cable, and uses the machine shoulder press
rather than dumbbells on leg day.

**Plan.**
1. Add optional `variations` to a movement pattern (name, one-line how, poses, scene overrides),
   resolved by `variationMotion()` in `src/lib/exercise/patterns.ts`.
2. Lat pulldown gets three: wide overhand (bar), close neutral (V-handle, forearms turned in so
   the hands stay together), underhand (shoulder-width bar). A switcher above the 3D figure picks
   one.
3. `overhead_triceps_extension` becomes a cable rope extension facing away from a high pulley.
   `dumbbell_shoulder_press` is dropped; the split links "Machine shoulder press" to the existing
   `shoulder_press` guide.

**How we'll check it.** Unit tests for `variationMotion`; forward-kinematics check that the close
grip stays narrow through the rep; visual check of each grip.

**Result.** Built as planned. `variationMotion` is unit-tested; the forward-kinematics check keeps
the close grip within ~10 cm of the midline through the rep. The switcher renders above the
figure; each grip has **not** been checked on screen yet (the browser was in use).
