# Mobile

Spotter is used on the gym floor, phone in one hand, between sets. Every page has to work at
375px wide with a thumb.

## Changes

### 2026-11-30: Mobile pass

**Problem.**
1. The 3D figure fills most of a phone screen, and its orbit controls take over one-finger
   drags (`touch-action: none`), so scrolling past a guide spins the figure instead. (Critical)
2. The nav sits at the top, out of thumb reach, and doesn't mark the current page.
3. On a phone, My split is three long stacked lists; finding today's day means scrolling.
4. In the split, only a small "3D guide" text link is tappable, not the exercise row.
5. Some controls are below the 44px touch minimum: camera angle buttons and result chips
   (`min-h-9`, 36px), and the "Show more" link in form results.
6. The guide's Play / scrubber / camera row wraps unevenly at 375px.

**Plan.**
1. `ExerciseStage`: on touch screens (`pointer: coarse`) don't mount `OrbitControls`; the camera
   looks at the figure from the chosen Front / Side / Back view. The page scrolls normally.
   Mouse users keep drag-to-turn.
2. `SiteHeader`: below `sm`, a fixed bottom tab bar (Scan, My split, Form check) with
   `aria-current="page"` on the active tab and room for the home indicator
   (`env(safe-area-inset-bottom)`, `viewport-fit=cover`). The top bar keeps only the logo on
   phones; the inline nav returns from `sm` up.
3. `/split`: a sticky Push / Pull / Legs jump bar on phones; each exercise row is one large link
   to its guide.
4. Raise the small controls to `min-h-11`.
5. Guide controls: Play and the scrubber share the first row; camera angles take a full-width
   second row on phones.

**How we'll check it.**
- `npm run typecheck && npm run lint && npm test` pass.
- At 375×812: scroll a guide page with a finger over the figure (page scrolls); switch views;
  tab bar marks the current page and doesn't cover content; split jump bar reaches each day.

**Result.** Built as planned in `exercise-stage.tsx`, `site-header.tsx`, `layout.tsx`,
`exercise-demo.tsx`, `split/page.tsx`, `form-results.tsx` and `form-check-flow.tsx`. Removing the
orbit controls on touch also fixes the home page hero, which trapped scrolling the same way even
with its controls disabled. The header reads the pathname inside a `Suspense` boundary, because
with `cacheComponents` an unknown `/machines/[pattern]` URL can't be resolved during prerender.
`npm run typecheck && npm run lint && npm test` pass. **Not yet checked at 375×812** (the browser
was in use, and the disk is too full for `next build`).
