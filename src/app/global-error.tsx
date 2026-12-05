"use client";

import Link from "next/link";
import { useEffect } from "react";
import "./globals.css";

// Replaces the root layout when it fails, so it brings its own document and
// styles (SHL fix 12).
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en">
      <body className="min-h-dvh bg-page text-ink antialiased">
        <title>FuelWell</title>
        <main className="mx-auto max-w-xl px-4 pt-16 md:px-9">
          <div role="alert">
            <p className="type-eyebrow text-primary-700">Something went wrong</p>
            <h1 className="type-display mt-2 text-ink">FuelWell did not load</h1>
            <p className="mt-2 text-[15px] leading-normal text-ink-muted">
              Nothing you logged is lost. Try again, or go back to Today.
            </p>
            <div className="mt-5 flex flex-col gap-2.5 md:flex-row">
              <button
                type="button"
                onClick={() => retry()}
                className="inline-flex min-h-12 items-center justify-center rounded-full bg-primary-700 px-8 text-[15px] font-bold text-white hover:bg-primary-800"
              >
                Try again
              </button>
              <Link
                href="/app/dashboard"
                className="inline-flex min-h-12 items-center justify-center rounded-full bg-surface px-8 text-[15px] font-bold text-primary-800 ring-1 ring-inset ring-hairline-strong"
              >
                Back to Today
              </Link>
            </div>
          </div>
        </main>
      </body>
    </html>
  );
}
