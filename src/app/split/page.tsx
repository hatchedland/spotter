import type { Metadata } from "next";
import Link from "next/link";
import { MUSCLE_LABELS } from "@/lib/exercise/muscles";
import { formatSets, SPLIT } from "@/lib/split/split";

export const metadata: Metadata = {
  title: "My split",
  description: "Push, pull and legs: the exercises, in order, with set counts and 3D guides.",
};

export default function SplitPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-12">
      <h1 className="font-display text-h1 font-bold">My split</h1>
      <p className="mt-3 max-w-prose text-steel">
        Push, pull, legs, in the order they&apos;re done. Tap an exercise to check the movement in 3D before your
        first set.
      </p>

      {/* Phones: jump straight to today's day. */}
      <nav aria-label="Days" className="sticky top-0 z-30 -mx-4 mt-6 bg-chalk/95 px-4 py-2 backdrop-blur lg:hidden">
        <ul className="grid grid-cols-3 gap-1 rounded-control bg-surface-sunk p-1">
          {SPLIT.map((day) => (
            <li key={day.id}>
              <a
                href={`#${day.id}`}
                className="flex min-h-11 items-center justify-center rounded-[0.45rem] text-small font-semibold text-steel hover:bg-surface hover:text-ink"
              >
                {day.name}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mt-4 grid gap-6 lg:mt-8 lg:grid-cols-3">
        {SPLIT.map((day) => (
          <section
            key={day.id}
            id={day.id}
            aria-labelledby={`${day.id}-title`}
            className="scroll-mt-20 overflow-hidden rounded-panel border border-line bg-surface"
          >
            <h2 id={`${day.id}-title`} className="border-b border-line px-5 py-4 font-display text-h2 font-bold">
              {day.name} day
            </h2>
            <ol className="divide-y divide-line">
              {day.exercises.map((ex, i) => {
                const detail = [formatSets(ex.sets), ex.note].filter(Boolean).join(" · ");
                return (
                  <li key={ex.name}>
                    <Link
                      href={`/machines/${ex.guide}`}
                      className="grid grid-cols-[1.75rem_1fr_auto] items-center gap-2 px-5 py-4 hover:bg-plate-wash"
                    >
                      <span aria-hidden className="self-start font-display text-h3 leading-none font-bold text-steel">
                        {i + 1}
                      </span>
                      <span>
                        <span className="block font-display text-h3 leading-tight font-bold">{ex.name}</span>
                        <span className="mt-1 block text-small text-steel">
                          {ex.muscles.map((m) => MUSCLE_LABELS[m]).join(", ")}
                        </span>
                        {detail ? <span className="mt-1 block text-small font-medium">{detail}</span> : null}
                      </span>
                      <span className="text-small font-medium text-plate">
                        3D<span aria-hidden> ›</span>
                        <span className="sr-only"> guide</span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
      </div>
    </div>
  );
}
