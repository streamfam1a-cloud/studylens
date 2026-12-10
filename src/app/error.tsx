"use client";

import { useEffect } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

export default function StudyError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("StudyLens route error", error);
  }, [error]);

  return (
    <main className="grid min-h-screen place-items-center bg-[#f4f7fb] px-5 py-12 text-slate-950">
      <section className="w-full max-w-lg rounded-[2rem] border border-slate-200 bg-white p-7 text-center shadow-[0_24px_70px_rgba(15,23,42,0.14)] sm:p-10">
        <span className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-[1.4rem] bg-rose-100 text-rose-700">
          <AlertTriangle className="h-8 w-8" />
        </span>
        <h1 className="text-3xl font-black tracking-tight">The study desk needs a restart</h1>
        <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-slate-600">
          A rendering or browser state problem occurred. Your saved study history remains in the database. Retry to reload the interactive scanner.
        </p>
        {error.message && <p className="mt-4 rounded-2xl bg-slate-50 p-3 text-left font-mono text-xs leading-5 text-slate-500">{error.message.slice(0, 240)}</p>}
        <button
          type="button"
          onClick={reset}
          className="mt-6 inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-slate-950 px-6 text-sm font-black text-white transition hover:-translate-y-0.5 hover:bg-slate-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-200"
        >
          <RotateCcw className="h-4 w-4" /> Try again
        </button>
      </section>
    </main>
  );
}
