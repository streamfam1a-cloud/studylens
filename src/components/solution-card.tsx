"use client";

import { useState } from "react";
import {
  AlertTriangle,
  BookOpenCheck,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  Lightbulb,
  ListChecks,
  Volume2,
} from "lucide-react";
import type { StudySolution } from "@/lib/study-types";
import { DiagramPreview } from "@/components/diagram-preview";

const TYPE_LABELS: Record<StudySolution["detectedType"], string> = {
  "multiple-choice": "Multiple choice",
  "short-answer": "Short answer",
  worked: "Worked problem",
  drawing: "Connect / plot",
};

interface SolutionCardProps {
  solution: StudySolution;
  saved?: boolean;
}

export function SolutionCard({ solution, saved = true }: SolutionCardProps) {
  const [copied, setCopied] = useState(false);
  const [speaking, setSpeaking] = useState(false);

  const copyAnswer = async () => {
    const text = `${solution.answer}\n\n${solution.explanation}\n\n${solution.steps.join("\n")}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  const speak = () => {
    if (!("speechSynthesis" in window)) return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const utterance = new SpeechSynthesisUtterance(`${solution.answer}. ${solution.explanation}`);
    utterance.rate = 0.96;
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const confidenceTone = solution.confidence >= 80 ? "bg-emerald-500" : solution.confidence >= 50 ? "bg-amber-500" : "bg-rose-500";

  return (
    <article className="overflow-hidden rounded-[1.75rem] border border-slate-200 bg-white shadow-[0_20px_60px_rgba(15,23,42,0.10)]">
      <div className="border-b border-slate-100 bg-gradient-to-r from-cyan-50 via-white to-violet-50 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-950 px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.12em] text-white">
                <BookOpenCheck className="h-3.5 w-3.5" />
                {TYPE_LABELS[solution.detectedType]}
              </span>
              {saved && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                  <CheckCircle2 className="h-3.5 w-3.5" /> Saved
                </span>
              )}
            </div>
            <h2 className="text-xl font-black tracking-tight text-slate-950 sm:text-2xl">Study answer</h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={speak}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-700 transition hover:-translate-y-0.5 hover:border-cyan-300 hover:text-cyan-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-100"
              aria-label={speaking ? "Stop reading answer" : "Read answer aloud"}
            >
              <Volume2 className="h-4.5 w-4.5" />
            </button>
            <button
              type="button"
              onClick={copyAnswer}
              className="inline-flex h-10 items-center gap-2 rounded-full border border-slate-200 bg-white px-3.5 text-sm font-bold text-slate-700 transition hover:-translate-y-0.5 hover:border-cyan-300 hover:text-cyan-700 focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-100"
            >
              {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </div>

        <div className="mt-4">
          <div className="mb-1.5 flex items-center justify-between text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">
            <span>Confidence</span>
            <span>{solution.confidence}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-200">
            <div className={`h-full rounded-full ${confidenceTone} transition-all duration-700`} style={{ width: `${solution.confidence}%` }} />
          </div>
        </div>
      </div>

      <div className="space-y-5 p-4 sm:p-6">
        <section className="rounded-2xl border-2 border-cyan-200 bg-cyan-50/80 p-4 sm:p-5">
          <p className="mb-1 text-[11px] font-black uppercase tracking-[0.16em] text-cyan-800">Final answer</p>
          <p className="whitespace-pre-wrap text-lg font-extrabold leading-snug text-slate-950 sm:text-2xl">{solution.answer}</p>
        </section>

        {solution.choices.length > 0 && (
          <section>
            <h3 className="mb-2 text-sm font-black uppercase tracking-[0.12em] text-slate-500">Parsed options</h3>
            <div className="grid gap-2">
              {solution.choices.map((choice) => {
                const isAnswer = solution.answer.includes(choice.slice(0, 12)) || solution.answer === choice;
                return (
                  <div
                    key={choice}
                    className={`rounded-2xl border px-4 py-3 text-sm font-semibold sm:text-base ${
                      isAnswer ? "border-emerald-300 bg-emerald-50 text-emerald-950" : "border-slate-200 bg-slate-50 text-slate-700"
                    }`}
                  >
                    {choice}
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {solution.diagramPoints && solution.diagramPoints.length >= 2 && (
          <section className="space-y-3">
            <h3 className="flex items-center gap-2 text-sm font-black uppercase tracking-[0.12em] text-slate-500">
              <ListChecks className="h-4 w-4" /> Connect preview
            </h3>
            <DiagramPreview points={solution.diagramPoints} />
          </section>
        )}

        <section>
          <h3 className="mb-2 flex items-center gap-2 text-base font-black text-slate-950">
            <Lightbulb className="h-5 w-5 text-amber-500" /> Explanation
          </h3>
          <p className="whitespace-pre-wrap text-[15px] leading-7 text-slate-700">{solution.explanation}</p>
        </section>

        {solution.steps.length > 0 && (
          <section>
            <h3 className="mb-3 flex items-center gap-2 text-base font-black text-slate-950">
              <ListChecks className="h-5 w-5 text-cyan-700" /> Solution steps
            </h3>
            <ol className="space-y-2.5">
              {solution.steps.map((step, index) => (
                <li key={`${index}-${step.slice(0, 24)}`} className="flex gap-3 rounded-2xl bg-slate-50 p-3.5 text-sm leading-6 text-slate-700">
                  <span className="flex h-6 w-6 flex-none items-center justify-center rounded-full bg-cyan-700 text-xs font-black text-white">{index + 1}</span>
                  <span className="whitespace-pre-wrap">{step}</span>
                </li>
              ))}
            </ol>
          </section>
        )}

        {solution.sources && solution.sources.length > 0 && (
          <section>
            <h3 className="mb-2 text-sm font-black uppercase tracking-[0.12em] text-slate-500">Sources</h3>
            <div className="flex flex-wrap gap-2">
              {solution.sources.map((source) => (
                <a
                  key={source.url}
                  href={source.url}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex max-w-full items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-cyan-800 transition hover:border-cyan-300 hover:bg-cyan-50"
                >
                  <BookOpenCheck className="h-3.5 w-3.5 flex-none" />
                  <span className="truncate">{source.publisher ? `${source.publisher}: ` : ""}{source.title}</span>
                </a>
              ))}
            </div>
          </section>
        )}

        {solution.warnings.length > 0 && (
          <section className="space-y-2 rounded-2xl border border-amber-200 bg-amber-50 p-4">
            {solution.warnings.map((warning, index) => (
              <p key={index} className="flex gap-2 text-sm leading-6 text-amber-900">
                <AlertTriangle className="mt-1 h-4 w-4 flex-none" />
                <span>{warning}</span>
              </p>
            ))}
          </section>
        )}

        <p className="flex items-center gap-2 border-t border-slate-100 pt-4 text-[11px] font-bold uppercase tracking-[0.12em] text-slate-400">
          <Cpu className="h-3.5 w-3.5" /> {solution.engine}
        </p>
      </div>
    </article>
  );
}
