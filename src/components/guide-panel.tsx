"use client";

import {
  Camera,
  CheckCircle2,
  CircleHelp,
  Waypoints,
  Keyboard,
  ListChecks,
  ScanText,
  ShieldCheck,
  SquareFunction,
  Sparkles,
} from "lucide-react";

const TYPE_GUIDES = [
  {
    icon: ListChecks,
    title: "Multiple choice",
    body: "OCR preserves A–F options. The engine matches numeric answers locally; connect a vision/chat model for conceptual choices.",
    color: "from-cyan-500 to-blue-600",
  },
  {
    icon: CircleHelp,
    title: "Short answer",
    body: "Get a direct response, concise explanation, knowledge citations when available, and model-generated written answers with AI.",
    color: "from-violet-500 to-fuchsia-600",
  },
  {
    icon: SquareFunction,
    title: "Worked questions",
    body: "Safe local parsing handles arithmetic, linear/quadratic equations, percentages, and common area formulas with step-by-step checks.",
    color: "from-emerald-500 to-teal-600",
  },
  {
    icon: Waypoints,
    title: "Connect / plot points",
    body: "Transcribe or OCR coordinate pairs such as A(1,4), B(3,2). The app orders the points and draws an interactive SVG preview.",
    color: "from-amber-500 to-orange-600",
  },
];

const STEPS = [
  { icon: Camera, title: "Capture one frame", body: "Use the rear camera or upload a clear, well-lit photo. Hold the phone steady and align the question inside the guide." },
  { icon: ScanText, title: "Extract and correct", body: "Run on-device OCR, then edit any missed symbols, exponents, parentheses, or answer choices before solving." },
  { icon: Keyboard, title: "Choose question type", body: "Auto detect works for most prompts, or manually select multiple choice, short answer, worked problem, or connect/plot." },
  { icon: Sparkles, title: "Review and save", body: "Read the final answer, steps, warnings, and sources. Everything is saved to your personal study history." },
];

export function GuidePanel() {
  return (
    <div className="space-y-5">
      <section className="overflow-hidden rounded-[2rem] bg-slate-950 p-6 text-white shadow-[0_24px_70px_rgba(15,23,42,0.25)] sm:p-8">
        <p className="text-xs font-black uppercase tracking-[0.18em] text-cyan-300">How StudyLens works</p>
        <h2 className="mt-2 max-w-2xl text-3xl font-black leading-tight tracking-tight sm:text-4xl">
          A camera study desk for practice, homework review, and guided revision.
        </h2>
        <p className="mt-3 max-w-2xl text-sm leading-7 text-slate-300 sm:text-base">
          StudyLens combines a rear-camera scanner, browser OCR, a deterministic math/coordinate engine, optional AI vision, knowledge lookup, and persistent history.
        </p>
      </section>

      <section className="grid gap-3 sm:grid-cols-2">
        {TYPE_GUIDES.map((item) => (
          <article key={item.title} className="rounded-[1.75rem] border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
            <span className={`mb-4 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${item.color} text-white shadow-lg`}>
              <item.icon className="h-6 w-6" />
            </span>
            <h3 className="text-lg font-black tracking-tight text-slate-950">{item.title}</h3>
            <p className="mt-1.5 text-sm leading-6 text-slate-600">{item.body}</p>
          </article>
        ))}
      </section>

      <section className="rounded-[2rem] border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <h3 className="text-xl font-black tracking-tight text-slate-950">Recommended scan workflow</h3>
        <div className="mt-5 grid gap-4 md:grid-cols-4">
          {STEPS.map((step, index) => (
            <div key={step.title} className="relative rounded-2xl bg-slate-50 p-4">
              <span className="absolute right-4 top-3 text-4xl font-black text-slate-200">{index + 1}</span>
              <step.icon className="relative h-7 w-7 text-cyan-700" />
              <h4 className="relative mt-3 text-base font-black text-slate-950">{step.title}</h4>
              <p className="relative mt-1 text-sm leading-6 text-slate-600">{step.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="rounded-[2rem] border border-cyan-200 bg-cyan-50 p-5 sm:p-7">
        <div className="flex gap-4">
          <span className="flex h-12 w-12 flex-none items-center justify-center rounded-2xl bg-cyan-700 text-white">
            <ShieldCheck className="h-6 w-6" />
          </span>
          <div>
            <h3 className="text-xl font-black tracking-tight text-slate-950">Designed for legitimate study support</h3>
            <p className="mt-2 text-sm leading-7 text-slate-700">
              The app does not provide a hidden overlay, continuous scroll watching, automatic test detection, or hands-off answering during a live assessment. Those features would facilitate cheating and are intentionally excluded. Use StudyLens for practice questions, permitted homework, revision, and teacher-allowed open-material work.
            </p>
            <ul className="mt-4 grid gap-2 text-sm font-semibold text-slate-800 sm:grid-cols-2">
              {["Deliberate capture per question", "Editable OCR before analysis", "Transparent confidence and warnings", "Optional user-controlled AI key"].map((item) => (
                <li key={item} className="flex items-center gap-2 rounded-2xl bg-white/80 px-3 py-2.5">
                  <CheckCircle2 className="h-4.5 w-4.5 flex-none text-emerald-600" /> {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
    </div>
  );
}
