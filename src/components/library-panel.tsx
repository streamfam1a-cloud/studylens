"use client";

import { useState } from "react";
import {
  ArrowLeft,
  BookMarked,
  CalendarDays,
  ChevronRight,
  History,
  Image as ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
} from "lucide-react";
import type { SavedQuestionDto, SessionDto, StudySolution } from "@/lib/study-types";
import { SolutionCard } from "@/components/solution-card";

interface LibraryPanelProps {
  sessions: SessionDto[];
  loading: boolean;
  selectedSession: SessionDto | null;
  onRefresh: () => void;
  onOpenSession: (id: string) => Promise<void>;
  onDeleteSession: (id: string) => Promise<void>;
  onNewScan: () => void;
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(value));
}

function toSolution(question: SavedQuestionDto): StudySolution {
  return {
    answer: question.answer,
    explanation: question.explanation,
    steps: question.steps,
    detectedType: question.detectedType as StudySolution["detectedType"],
    choices: question.choices,
    diagramPoints: question.diagramPoints ?? [],
    sources: question.sources ?? [],
    confidence: question.confidence,
    engine: question.engine,
    warnings: [],
  };
}

export function LibraryPanel({
  sessions,
  loading,
  selectedSession,
  onRefresh,
  onOpenSession,
  onDeleteSession,
  onNewScan,
}: LibraryPanelProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  if (selectedSession) {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onOpenSession("")}
            className="inline-flex min-h-11 items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 text-sm font-black text-slate-800 transition hover:border-cyan-300 hover:bg-cyan-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-100"
          >
            <ArrowLeft className="h-4 w-4" /> All study sets
          </button>
          <button
            type="button"
            onClick={onNewScan}
            className="inline-flex min-h-11 items-center gap-2 rounded-2xl bg-cyan-600 px-4 text-sm font-black text-white transition hover:-translate-y-0.5 hover:bg-cyan-500 focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-100"
          >
            <Plus className="h-4 w-4" /> New scan
          </button>
        </div>

        <header className="rounded-[1.75rem] border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-black uppercase tracking-[0.16em] text-cyan-700">{selectedSession.subject}</p>
          <h2 className="mt-1 text-2xl font-black tracking-tight text-slate-950">{selectedSession.title}</h2>
          <p className="mt-2 flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-500">
            <CalendarDays className="h-4 w-4" /> {formatDate(selectedSession.updatedAt)}
            <span aria-hidden>•</span>
            {selectedSession.questions?.length ?? selectedSession.questionCount ?? 0} saved answers
          </p>
        </header>

        <div className="space-y-4">
          {(selectedSession.questions ?? []).map((question) => {
            const expanded = expandedId === question.id;
            return (
              <article key={question.id} className="overflow-hidden rounded-[1.75rem] border border-slate-200 bg-white shadow-sm">
                <button
                  type="button"
                  onClick={() => setExpandedId(expanded ? null : question.id)}
                  className="flex w-full items-start gap-3 p-4 text-left transition hover:bg-slate-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-100 sm:p-5"
                  aria-expanded={expanded}
                >
                  {question.imageData ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={question.imageData} alt="" className="h-16 w-16 flex-none rounded-2xl border border-slate-200 object-cover" />
                  ) : (
                    <span className="flex h-16 w-16 flex-none items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                      <ImageIcon className="h-7 w-7" />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="mb-1 inline-flex rounded-full bg-cyan-50 px-2.5 py-1 text-[10px] font-black uppercase tracking-[0.12em] text-cyan-800">{question.detectedType}</span>
                    <span className="line-clamp-2 block text-sm font-bold leading-6 text-slate-900 sm:text-base">{question.prompt}</span>
                    <span className="mt-1 line-clamp-1 block text-sm text-slate-500">{question.answer}</span>
                  </span>
                  <ChevronRight className={`mt-2 h-5 w-5 flex-none text-slate-400 transition-transform ${expanded ? "rotate-90" : ""}`} />
                </button>
                {expanded && (
                  <div className="border-t border-slate-100 p-3 sm:p-4">
                    <SolutionCard solution={toSolution(question)} />
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-2xl font-black tracking-tight text-slate-950">
            <History className="h-6 w-6 text-cyan-700" /> Study history
          </h2>
          <p className="mt-1 text-sm text-slate-600">Saved scans, explanations, and coordinate previews.</p>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex h-11 w-11 flex-none items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 transition hover:border-cyan-300 hover:text-cyan-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-100"
          aria-label="Refresh history"
        >
          <RefreshCw className={`h-4.5 w-4.5 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {loading ? (
        <div className="grid place-items-center rounded-[1.75rem] border border-slate-200 bg-white p-12 text-slate-500">
          <Loader2 className="mb-3 h-8 w-8 animate-spin text-cyan-600" />
          <p className="text-sm font-bold">Loading study sets…</p>
        </div>
      ) : sessions.length === 0 ? (
        <div className="rounded-[2rem] border border-dashed border-slate-300 bg-white/80 p-8 text-center sm:p-12">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-[1.5rem] bg-cyan-50 text-cyan-700">
            <BookMarked className="h-8 w-8" />
          </div>
          <h3 className="text-xl font-black text-slate-950">No saved study sets yet</h3>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-600">
            Capture a practice question in the Scan tab. Every generated explanation is automatically saved here on this device’s database.
          </p>
          <button
            type="button"
            onClick={onNewScan}
            className="mt-5 inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-cyan-600 px-5 text-sm font-black text-white transition hover:-translate-y-0.5 hover:bg-cyan-500 focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-100"
          >
            <Plus className="h-4 w-4" /> Start first scan
          </button>
        </div>
      ) : (
        <div className="grid gap-3">
          {sessions.map((session) => (
            <div key={session.id} className="group flex items-stretch gap-2">
              <button
                type="button"
                onClick={() => void onOpenSession(session.id)}
                className="flex min-w-0 flex-1 items-center gap-3 rounded-[1.5rem] border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-cyan-300 hover:shadow-md focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-100"
              >
                <span className="flex h-12 w-12 flex-none items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-100 to-violet-100 text-cyan-800">
                  <BookMarked className="h-6 w-6" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base font-black text-slate-950">{session.title}</span>
                  <span className="mt-0.5 block truncate text-xs font-bold uppercase tracking-[0.12em] text-cyan-700">{session.subject}</span>
                  <span className="mt-1 block text-xs font-medium text-slate-500">
                    {formatDate(session.updatedAt)} • {session.questionCount ?? 0} answer{session.questionCount === 1 ? "" : "s"}
                  </span>
                </span>
                <ChevronRight className="h-5 w-5 flex-none text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-cyan-700" />
              </button>
              <button
                type="button"
                onClick={() => void onDeleteSession(session.id)}
                className="inline-flex w-12 flex-none items-center justify-center rounded-[1.5rem] border border-slate-200 bg-white text-slate-400 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 focus:outline-none focus-visible:ring-4 focus-visible:ring-rose-100"
                aria-label={`Delete ${session.title}`}
              >
                <Trash2 className="h-4.5 w-4.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
