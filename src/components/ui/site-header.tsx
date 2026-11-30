"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

const NAV = [
  { href: "/scan", label: "Scan", icon: "M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M4 12h16" },
  { href: "/split", label: "My split", icon: "M5 6h14M5 12h14M5 18h9" },
  { href: "/form-check", label: "Form check", icon: "M4 7h11v10H4zM15 10l5-3v10l-5-3" },
] as const;

/** Guides opened from the split count as being in the split. */
function isActive(pathname: string | null, href: string) {
  if (pathname === null) return false;
  if (href === "/split") return pathname.startsWith("/split") || pathname.startsWith("/machines");
  return pathname.startsWith(href);
}

/**
 * The pathname is unknown while prerendering a guide URL that isn't a known pattern, so the
 * header renders without an active tab until it resolves.
 */
export function SiteHeader() {
  return (
    <Suspense fallback={<HeaderView pathname={null} />}>
      <ActiveHeader />
    </Suspense>
  );
}

function ActiveHeader() {
  return <HeaderView pathname={usePathname()} />;
}

function HeaderView({ pathname }: { pathname: string | null }) {
  return (
    <>
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-8">
          <Link href="/" className="inline-flex min-h-11 items-center font-display text-2xl font-bold tracking-tight">
            Spotter
          </Link>
          <nav aria-label="Main" className="hidden sm:block">
            <ul className="flex gap-3 text-small font-medium">
              {NAV.map((item) => {
                const active = isActive(pathname, item.href);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={`inline-flex min-h-11 items-center rounded-control px-2.5 hover:text-ink ${
                        active ? "text-ink" : "text-steel"
                      }`}
                    >
                      {item.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </div>
      </header>

      {/* Phones: tabs at the bottom, inside thumb reach. */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden"
      >
        <ul className="grid grid-cols-3">
          {NAV.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-14 flex-col items-center justify-center gap-0.5 text-[0.75rem] font-medium ${
                    active ? "text-plate" : "text-steel"
                  }`}
                >
                  <svg
                    aria-hidden
                    viewBox="0 0 24 24"
                    className="size-6"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.8}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d={item.icon} />
                  </svg>
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}
