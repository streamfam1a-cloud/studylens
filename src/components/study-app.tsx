"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  Camera,
  CheckCircle2,
  Compass,
  Download,
  GraduationCap,
  History,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  ScanLine,
  ScanText,
  Settings,
  ShieldCheck,
  Sparkles,
  Type,
  Wand2,
  X,
  Zap,
} from "lucide-react";
import { CameraScanner } from "@/components/camera-scanner";
import { SolutionCard } from "@/components/solution-card";
import { LibraryPanel } from "@/components/library-panel";
import { GuidePanel } from "@/components/guide-panel";
import { SettingsPanel } from "@/components/settings-panel";
import { InstallAppButton } from "@/components/install-app";
import { extractTextFromImage } from "@/lib/ocr-client";
import { QUESTION_TYPES, type QuestionTypeId, type SessionDto, type StudySolution } from "@/lib/study-types";

type Tab = "scan" | "library" | "guide";

interface AnalyzeOptions {
  promptText?: string;
  image?: string | null;
}

interface AnalyzeResponse {
  solution: StudySolution;
  question?: { id: string };
  sessionId?: string;
  aiConfigured?: boolean;
  aiError?: string | null;
  warning?: string;
  error?: string;
}

const SAMPLES = [
  {
    label: "Math MCQ",
    prompt: "Solve 3x + 7 = 22.\nA. x = 3\nB. x = 5\nC. x = 7\nD. x = 15",
    type: "multiple-choice" as QuestionTypeId,
  },
  {
    label: "Short answer",
    prompt: "Explain what photosynthesis is in two clear study sentences.",
    type: "short-answer" as QuestionTypeId,
  },
  {
    label: "Worked geometry",
    prompt: "Calculate the area of a circle with radius 6. Show the formula, substitution, and final answer.",
    type: "worked" as QuestionTypeId,
  },
  {
    label: "Connect points",
    prompt: "Connect the points in order: A(1, 2), B(4, 6), C(7, 3), D(5, 0).",
    type: "drawing" as QuestionTypeId,
  },
];

export default function StudyApp() {
  const [tab, setTab] = useState<Tab>("scan");
  const [imageData, setImageData] = useState<string | null>(null);
  const [prompt, setPrompt] = useState("");
  const [questionType, setQuestionType] = useState<QuestionTypeId>("auto");
  const [ocr, setOcr] = useState<{ active: boolean; progress: number; label: string }>({ active: false, progress: 0, label: "" });
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState<StudySolution | null>(null);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [honorConfirmed, setHonorConfirmed] = useState(false);
  const [autoSolve, setAutoSolve] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState("gpt-4o-mini");
  const [serverAiConfigured, setServerAiConfigured] = useState(false);

  const [sessions, setSessions] = useState<SessionDto[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [selectedSession, setSelectedSession] = useState<SessionDto | null>(null);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [subject, setSubject] = useState("General study");

  const resultRef = useRef<HTMLDivElement | null>(null);
  const promptRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    try {
      setHonorConfirmed(window.localStorage.getItem("studylens-honor") === "true");
      setApiKey(window.localStorage.getItem("studylens-api-key") ?? "");
      setModel(window.localStorage.getItem("studylens-model") ?? "gpt-4o-mini");
    const savedAuto = window.localStorage.getItem("studylens-autosolve");
    setAutoSolve(savedAuto === null ? true : savedAuto === "true");

    const requestedTab = new URLSearchParams(window.location.search).get("tab");
    if (requestedTab === "library" || requestedTab === "guide") setTab(requestedTab);
    } catch {
      // Storage can be unavailable in private previews; app still works in memory.
    }

    fetch("/api/ai-status")
      .then((response) => response.json())
      .then((data: { serverAiConfigured?: boolean }) => setServerAiConfigured(Boolean(data.serverAiConfigured)))
      .catch(() => setServerAiConfigured(false));

    void fetchSessions();
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const fetchSessions = useCallback(async () => {
    setSessionsLoading(true);
    try {
      const response = await fetch("/api/sessions", { cache: "no-store" });
      const data = (await response.json()) as { sessions?: SessionDto[]; error?: string };
      if (!response.ok) throw new Error(data.error ?? "History unavailable");
      setSessions(data.sessions ?? []);
    } catch {
      setSessions([]);
    } finally {
      setSessionsLoading(false);
    }
  }, []);

  const persistSetting = (key: string, value: string) => {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Ignore storage failures.
    }
  };

  const confirmHonor = () => {
    setHonorConfirmed(true);
    persistSetting("studylens-honor", "true");
    setNotice("Confirmed. Capture a question or try a sample.");
  };

  const toggleAutoSolve = () => {
    const next = !autoSolve;
    setAutoSolve(next);
    persistSetting("studylens-autosolve", String(next));
  };

  const updateApiKey = (value: string) => {
    setApiKey(value);
    persistSetting("studylens-api-key", value);
  };

  const updateModel = (value: string) => {
    setModel(value);
    persistSetting("studylens-model", value);
  };

  const runOcr = useCallback(
    async (source?: string | null): Promise<string | null> => {
      const dataUrl = source ?? imageData;
      if (!dataUrl) {
        setError("Capture or choose a question image first.");
        return null;
      }

      setError(null);
      setOcr({ active: true, progress: 3, label: "Starting OCR engine" });
      try {
        const text = await extractTextFromImage(dataUrl, (progress, label) => {
          setOcr({ active: true, progress: Math.max(4, progress), label });
        });
        const cleaned = text.trim();
        setPrompt(cleaned);
        if (cleaned.length < 4) {
          setError("OCR found little or no text. Retake closer, improve lighting, or type the question.");
        } else {
          setNotice(`Extracted ${cleaned.length} characters. Review the text, then analyze.`);
        }
        return cleaned;
      } catch {
        setError("The OCR engine could not load in this browser. Check your connection, or type the question below.");
        return null;
      } finally {
        setOcr((current) => ({ ...current, active: false }));
      }
    },
    [imageData],
  );

  const analyzeQuestion = useCallback(
    async (options: AnalyzeOptions = {}) => {
      const finalPrompt = (options.promptText ?? prompt).trim();
      const finalImage = options.image !== undefined ? options.image : imageData;

      if (!finalPrompt && !finalImage) {
        setError("Add question text or capture an image before analysis.");
        return;
      }
      if (!honorConfirmed) {
        setError("Please confirm permitted study use before saving and analyzing a question.");
        return;
      }

      setError(null);
      setAnalyzing(true);
      setResult(null);
      setSaved(false);

      try {
        const response = await fetch("/api/study/analyze", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            prompt: finalPrompt,
            questionType,
            imageData: finalImage,
            sessionId: currentSessionId,
            subject,
            honorConfirmed,
            apiKey: apiKey.trim(),
            model: model.trim(),
          }),
        });
        const data = (await response.json()) as AnalyzeResponse;
        if (!response.ok || !data.solution) {
          throw new Error(data.error ?? "The study analysis could not be completed.");
        }

        setResult(data.solution);
        setSaved(Boolean(data.question));
        if (data.sessionId) setCurrentSessionId(data.sessionId);
        if (data.warning) setNotice(data.warning);
        else if (data.aiError) setNotice(`AI fallback used: ${data.aiError.slice(0, 120)}`);
        else setNotice("Answer generated and saved to study history.");

        void fetchSessions();
        if (selectedSession?.id && data.sessionId === selectedSession.id) {
          const detail = await fetch(`/api/sessions/${selectedSession.id}`, { cache: "no-store" });
          if (detail.ok) {
            const detailData = (await detail.json()) as { session: SessionDto };
            setSelectedSession(detailData.session);
          }
        }

        window.setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
      } catch (analysisError) {
        setError(analysisError instanceof Error ? analysisError.message : "Analysis failed. Please try again.");
      } finally {
        setAnalyzing(false);
      }
    },
    [apiKey, currentSessionId, honorConfirmed, imageData, model, prompt, questionType, selectedSession?.id, subject, fetchSessions],
  );

  const handleCapture = useCallback(
    async (dataUrl: string) => {
      setImageData(dataUrl);
      setResult(null);
      setSaved(false);
      setError(null);
      const text = await runOcr(dataUrl);
      if (honorConfirmed && autoSolve && text && text.trim().length >= 8) {
        await analyzeQuestion({ promptText: text, image: dataUrl });
      }
    },
    [analyzeQuestion, autoSolve, honorConfirmed, runOcr],
  );

  const clearCapture = useCallback(() => {
    setImageData(null);
    setOcr({ active: false, progress: 0, label: "" });
  }, []);

  const loadSample = (sample: (typeof SAMPLES)[number]) => {
    setTab("scan");
    setImageData(null);
    setResult(null);
    setSaved(false);
    setError(null);
    setPrompt(sample.prompt);
    setQuestionType(sample.type);
    window.setTimeout(() => promptRef.current?.focus(), 60);
  };

  const openSession = useCallback(
    async (id: string) => {
      if (!id) {
        setSelectedSession(null);
        return;
      }
      try {
        const response = await fetch(`/api/sessions/${id}`, { cache: "no-store" });
        const data = (await response.json()) as { session: SessionDto; error?: string };
        if (!response.ok) throw new Error(data.error);
        setSelectedSession(data.session);
        setCurrentSessionId(id);
      } catch {
        setError("That study set could not be opened.");
      }
    },
    [],
  );

  const deleteSession = useCallback(
    async (id: string) => {
      const confirmed = window.confirm("Delete this study set and all saved answers?");
      if (!confirmed) return;
      try {
        const response = await fetch(`/api/sessions/${id}`, { method: "DELETE" });
        if (!response.ok) throw new Error();
        if (selectedSession?.id === id) setSelectedSession(null);
        if (currentSessionId === id) setCurrentSessionId(null);
        setNotice("Study set deleted.");
        await fetchSessions();
      } catch {
        setError("The study set could not be deleted.");
      }
    },
    [currentSessionId, fetchSessions, selectedSession?.id],
  );

  const startNewScan = useCallback(() => {
    setTab("scan");
    setSelectedSession(null);
    setCurrentSessionId(null);
    setPrompt("");
    setImageData(null);
    setResult(null);
    setSaved(false);
    setError(null);
    setNotice(null);
  }, []);

  const navItems: Array<{ id: Tab; label: string; icon: typeof ScanLine }> = [
    { id: "scan", label: "Scan", icon: ScanLine },
    { id: "library", label: "Library", icon: History },
    { id: "guide", label: "Guide", icon: Compass },
  ];

  return (
    <div className="min-h-screen bg-[#f4f7fb] text-slate-950">
      <header className="sticky top-0 z-40 border-b border-white/60 bg-[#f4f7fb]/85 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <button type="button" onClick={() => setTab("scan")} className="flex min-w-0 items-center gap-3 text-left focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-100 rounded-2xl">
            <span className="flex h-11 w-11 flex-none items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-500 via-sky-600 to-violet-600 text-white shadow-[0_12px_30px_rgba(8,145,178,0.30)]">
              <GraduationCap className="h-6 w-6" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-lg font-black leading-tight tracking-tight sm:text-xl">StudyLens</span>
              <span className="block truncate text-[11px] font-bold uppercase tracking-[0.16em] text-cyan-800">Camera study support</span>
            </span>
          </button>

          <nav className="hidden items-center gap-1 rounded-full border border-slate-200 bg-white p-1 shadow-sm md:flex" aria-label="Primary">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`inline-flex min-h-10 items-center gap-2 rounded-full px-4 text-sm font-black transition focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-100 ${
                  tab === item.id ? "bg-slate-950 text-white shadow" : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"
                }`}
                aria-current={tab === item.id ? "page" : undefined}
              >
                <item.icon className="h-4 w-4" /> {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <InstallAppButton />
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="relative inline-flex min-h-11 items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 text-sm font-black text-slate-800 shadow-sm transition hover:-translate-y-0.5 hover:border-cyan-300 hover:text-cyan-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-100 sm:px-4"
            >
            <Settings className="h-4.5 w-4.5" />
            <span className="hidden sm:inline">AI settings</span>
              <span className={`absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full border-2 border-white ${serverAiConfigured || apiKey ? "bg-emerald-500" : "bg-amber-400"}`} />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 pb-28 pt-5 sm:px-6 md:pb-12 md:pt-8">
        {notice && (
          <div className="fixed left-1/2 top-[4.75rem] z-50 flex w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 items-start gap-3 rounded-2xl border border-emerald-200 bg-white/95 p-4 shadow-2xl backdrop-blur">
            <CheckCircle2 className="mt-0.5 h-5 w-5 flex-none text-emerald-600" />
            <p className="flex-1 text-sm font-bold leading-6 text-slate-800">{notice}</p>
            <button type="button" onClick={() => setNotice(null)} className="text-slate-400 transition hover:text-slate-700" aria-label="Dismiss message">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {error && (
          <div className="mb-5 flex items-start gap-3 rounded-[1.5rem] border border-rose-200 bg-rose-50 p-4 text-rose-950">
            <AlertTriangle className="mt-0.5 h-5 w-5 flex-none text-rose-600" />
            <p className="flex-1 text-sm font-bold leading-6">{error}</p>
            <button type="button" onClick={() => setError(null)} className="text-rose-400 transition hover:text-rose-700" aria-label="Dismiss error">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {tab === "scan" && (
          <>
            <section className="mb-6 max-w-3xl">
              <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-cyan-200 bg-white px-3 py-1.5 text-xs font-black uppercase tracking-[0.14em] text-cyan-800 shadow-sm">
                <Camera className="h-3.5 w-3.5" /> Phone & tablet rear-camera ready
              </div>
              <h1 className="text-[clamp(2.1rem,6vw,4.6rem)] font-black leading-[0.95] tracking-[-0.055em] text-slate-950">
                Point. Capture. <span className="bg-gradient-to-r from-cyan-600 via-sky-600 to-violet-600 bg-clip-text text-transparent">Understand.</span>
              </h1>
              <p className="mt-4 max-w-2xl text-base leading-7 text-slate-600 sm:text-lg">
                A hand-off study desk for practice questions—camera scan, OCR, worked steps, multiple-choice matching, short-answer explanations, and connect-the-point previews.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <a
                  href="/install"
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-slate-950 px-5 text-sm font-black text-white shadow-[0_14px_34px_rgba(15,23,42,0.22)] transition hover:-translate-y-0.5 hover:bg-slate-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-200"
                >
                  <Download className="h-4.5 w-4.5 text-cyan-300" />
                  Android APK installer
                </a>
                <a
                  href="/api/download/apk"
                  className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 text-sm font-black text-slate-800 shadow-sm transition hover:-translate-y-0.5 hover:border-cyan-300 hover:bg-cyan-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-100"
                >
                  <Download className="h-4.5 w-4.5" />
                  Download .apk
                </a>
              </div>
            </section>

            <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] xl:gap-7">
              <div className="min-w-0 space-y-4">
                {!honorConfirmed ? (
                  <section className="rounded-[1.75rem] border border-cyan-200 bg-gradient-to-br from-cyan-50 via-white to-violet-50 p-5 shadow-sm">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                      <span className="flex h-12 w-12 flex-none items-center justify-center rounded-2xl bg-cyan-700 text-white">
                        <ShieldCheck className="h-6 w-6" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <h2 className="text-lg font-black tracking-tight text-slate-950">Confirm permitted study use</h2>
                        <p className="mt-1 text-sm leading-6 text-slate-600">
                          StudyLens is for practice, homework review, and allowed open materials. It deliberately captures one question at a time and does not secretly watch or auto-answer live tests.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={confirmHonor}
                        className="inline-flex min-h-12 flex-none items-center justify-center gap-2 rounded-2xl bg-slate-950 px-5 text-sm font-black text-white transition hover:-translate-y-0.5 hover:bg-slate-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-200"
                      >
                        <CheckCircle2 className="h-5 w-5 text-cyan-300" /> I confirm
                      </button>
                    </div>
                  </section>
                ) : (
                  <section className="flex flex-col gap-3 rounded-[1.75rem] border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-black uppercase tracking-[0.14em] text-slate-400">Active study set</p>
                      <p className="truncate text-sm font-black text-slate-950">{currentSessionId ? "Answers are saving to this set" : "A new set will be created on first analysis"}</p>
                    </div>
                    <label className="relative min-w-0 flex-1 sm:max-w-48">
                      <span className="sr-only">Subject</span>
                      <BookOpen className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <select
                        value={subject}
                        onChange={(event) => setSubject(event.target.value)}
                        className="min-h-11 w-full appearance-none rounded-2xl border border-slate-200 bg-slate-50 pl-10 pr-4 text-sm font-bold text-slate-800 outline-none transition focus:border-cyan-400 focus:bg-white focus:ring-4 focus-visible:ring-cyan-100"
                      >
                        {["General study", "Mathematics", "Science", "English", "History", "Languages", "Computer Science", "Business", "Other"].map((item) => (
                          <option key={item}>{item}</option>
                        ))}
                      </select>
                    </label>
                    <button type="button" onClick={startNewScan} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl border border-slate-200 px-4 text-sm font-black text-slate-800 transition hover:border-cyan-300 hover:bg-cyan-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-100">
                      <RefreshCw className="h-4 w-4" /> New set
                    </button>
                  </section>
                )}

                <CameraScanner imageData={imageData} onCapture={(data) => void handleCapture(data)} onClear={clearCapture} onNotice={setNotice} />

                <section className="rounded-[1.75rem] border border-slate-200 bg-white p-4 shadow-[0_14px_40px_rgba(15,23,42,0.07)] sm:p-5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <label htmlFor="question-text" className="flex items-center gap-2 text-base font-black tracking-tight text-slate-950">
                      <Type className="h-5 w-5 text-cyan-700" /> Question text / OCR
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void runOcr()}
                        disabled={!imageData || ocr.active}
                        className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 text-xs font-black text-slate-800 transition hover:border-cyan-300 hover:bg-cyan-50 disabled:cursor-not-allowed disabled:opacity-45 focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-100"
                      >
                        {ocr.active ? <Loader2 className="h-4 w-4 animate-spin" /> : <ScanText className="h-4 w-4" />}
                        Extract text
                      </button>
                      <button
                        type="button"
                        onClick={() => setPrompt("")}
                        disabled={!prompt}
                        className="inline-flex min-h-10 items-center rounded-xl px-3 text-xs font-black text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-40 focus:outline-none focus-visible:ring-4 focus-visible:ring-slate-100"
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  <textarea
                    id="question-text"
                    ref={promptRef}
                    value={prompt}
                    onChange={(event) => setPrompt(event.target.value)}
                    rows={7}
                    placeholder="Capture a question and OCR will appear here, or type/paste it directly. Include answer choices like A. ... B. ..."
                    className="w-full resize-y rounded-2xl border border-slate-200 bg-slate-50 p-4 text-[15px] leading-7 text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-cyan-400 focus:bg-white focus:ring-4 focus:ring-cyan-100"
                  />

                  {ocr.active && (
                    <div className="mt-3 rounded-2xl border border-cyan-100 bg-cyan-50 p-3">
                      <div className="mb-1.5 flex items-center justify-between gap-3 text-xs font-black text-cyan-900">
                        <span className="flex min-w-0 items-center gap-2"><Loader2 className="h-3.5 w-3.5 flex-none animate-spin" /><span className="truncate">{ocr.label}</span></span>
                        <span>{ocr.progress}%</span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-cyan-100">
                        <div className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-violet-500 transition-all duration-300" style={{ width: `${ocr.progress}%` }} />
                      </div>
                    </div>
                  )}

                  <div className="mt-4">
                    <p className="mb-2 text-xs font-black uppercase tracking-[0.14em] text-slate-400">Question type</p>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                      {QUESTION_TYPES.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setQuestionType(item.id)}
                          title={item.hint}
                          className={`min-h-12 rounded-2xl border px-2.5 text-xs font-black transition focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-100 ${
                            questionType === item.id
                              ? "border-slate-950 bg-slate-950 text-white shadow-md"
                              : "border-slate-200 bg-white text-slate-700 hover:-translate-y-0.5 hover:border-cyan-300 hover:bg-cyan-50"
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <button type="button" onClick={toggleAutoSolve} className="flex items-center gap-3 text-left focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-100 rounded-xl">
                      <span className={`relative h-7 w-12 flex-none rounded-full transition ${autoSolve ? "bg-cyan-600" : "bg-slate-300"}`}>
                        <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${autoSolve ? "left-6" : "left-1"}`} />
                      </span>
                      <span className="text-sm font-bold text-slate-700">Auto-analyze after capture & OCR</span>
                    </button>
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500">
                      <Zap className="h-4 w-4 text-amber-500" /> {serverAiConfigured || apiKey ? "AI connected" : "Local + knowledge engine"}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => void analyzeQuestion()}
                    disabled={analyzing || (!prompt.trim() && !imageData) || !honorConfirmed}
                    className="mt-4 inline-flex min-h-14 w-full items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-cyan-600 via-sky-600 to-violet-600 px-6 text-base font-black text-white shadow-[0_18px_40px_rgba(8,145,178,0.28)] transition hover:-translate-y-0.5 hover:shadow-[0_22px_50px_rgba(79,70,229,0.30)] focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-200 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0"
                  >
                    {analyzing ? <Loader2 className="h-5 w-5 animate-spin" /> : <Wand2 className="h-5 w-5" />}
                    {analyzing ? "Analyzing question…" : "Get answer & study steps"}
                    {!analyzing && <Sparkles className="h-4 w-4 text-cyan-100" />}
                  </button>
                  {!honorConfirmed && <p className="mt-2 text-center text-xs font-bold text-amber-700">Confirm permitted study use above to enable analysis and saving.</p>}
                </section>
              </div>

              <div ref={resultRef} className="min-w-0 scroll-mt-24 space-y-4 lg:sticky lg:top-24">
                {analyzing && (
                  <section className="grid place-items-center rounded-[2rem] border border-slate-200 bg-white p-10 text-center shadow-sm">
                    <div className="relative mb-5 flex h-20 w-20 items-center justify-center">
                      <span className="absolute inset-0 animate-ping rounded-full bg-cyan-200/60" />
                      <span className="relative flex h-20 w-20 items-center justify-center rounded-[1.75rem] bg-gradient-to-br from-cyan-500 to-violet-600 text-white">
                        <Sparkles className="h-9 w-9 animate-pulse" />
                      </span>
                    </div>
                    <h2 className="text-xl font-black text-slate-950">Reading the question and preparing steps</h2>
                    <p className="mt-2 max-w-sm text-sm leading-6 text-slate-600">OCR correction, solver routing, AI generation, and safe database saving happen in one request.</p>
                  </section>
                )}

                {!analyzing && result && <SolutionCard solution={result} saved={saved} />}

                {!analyzing && !result && (
                  <section className="overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-sm">
                    <div className="relative border-b border-slate-100 bg-[radial-gradient(circle_at_20%_0%,#cffafe_0,transparent_38%),radial-gradient(circle_at_90%_20%,#ede9fe_0,transparent_34%)] p-6 sm:p-8">
                      <span className="mb-4 inline-flex h-14 w-14 items-center justify-center rounded-[1.35rem] bg-slate-950 text-cyan-300 shadow-xl">
                        <ScanLine className="h-7 w-7" />
                      </span>
                      <h2 className="text-2xl font-black tracking-tight text-slate-950">Your guided answer appears here</h2>
                      <p className="mt-2 text-sm leading-7 text-slate-600">
                        Capture a question and let OCR run, or try a built-in sample. For arbitrary diagrams and open-ended test wording, connect a vision-capable AI key in settings.
                      </p>
                    </div>
                    <div className="space-y-3 p-5 sm:p-6">
                      <p className="text-xs font-black uppercase tracking-[0.16em] text-slate-400">Try without a camera</p>
                      <div className="grid grid-cols-2 gap-2">
                        {SAMPLES.map((sample) => (
                          <button
                            key={sample.label}
                            type="button"
                            onClick={() => loadSample(sample)}
                            className="min-h-12 rounded-2xl border border-slate-200 bg-slate-50 px-3 text-left text-xs font-black text-slate-800 transition hover:-translate-y-0.5 hover:border-cyan-300 hover:bg-cyan-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-100 sm:text-sm"
                          >
                            {sample.label}
                          </button>
                        ))}
                      </div>
                      <div className="grid gap-2 pt-2 text-sm font-semibold text-slate-600">
                        <p className="flex items-center gap-2.5 rounded-2xl bg-slate-50 px-3.5 py-3"><ImageIcon className="h-4.5 w-4.5 flex-none text-cyan-700" /> Camera and album input work on phones and tablets.</p>
                        <p className="flex items-center gap-2.5 rounded-2xl bg-slate-50 px-3.5 py-3"><ShieldCheck className="h-4.5 w-4.5 flex-none text-emerald-600" /> No hidden scrolling watcher or stealth overlay.</p>
                      </div>
                    </div>
                  </section>
                )}
              </div>
            </div>
          </>
        )}

        {tab === "library" && (
          <LibraryPanel
            sessions={sessions}
            loading={sessionsLoading}
            selectedSession={selectedSession}
            onRefresh={fetchSessions}
            onOpenSession={openSession}
            onDeleteSession={deleteSession}
            onNewScan={startNewScan}
          />
        )}

        {tab === "guide" && <GuidePanel />}
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/92 px-2 pb-[env(safe-area-inset-bottom)] shadow-[0_-12px_40px_rgba(15,23,42,0.10)] backdrop-blur-xl md:hidden" aria-label="Mobile primary">
        <div className="mx-auto grid max-w-md grid-cols-4">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex min-h-[4.25rem] flex-col items-center justify-center gap-1 rounded-2xl text-[11px] font-black transition focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-100 ${
                tab === item.id ? "text-cyan-700" : "text-slate-500 hover:text-slate-900"
              }`}
              aria-current={tab === item.id ? "page" : undefined}
            >
              <span className={`flex h-9 w-14 items-center justify-center rounded-full transition ${tab === item.id ? "bg-cyan-100" : "bg-transparent"}`}>
                <item.icon className="h-5 w-5" />
              </span>
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="flex min-h-[4.25rem] flex-col items-center justify-center gap-1 rounded-2xl text-[11px] font-black text-slate-500 transition hover:text-slate-900 focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-100"
          >
            <span className="flex h-9 w-14 items-center justify-center rounded-full"><Settings className="h-5 w-5" /></span>
            AI
          </button>
        </div>
      </nav>

      <footer className="hidden border-t border-slate-200 bg-white/60 md:block">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-6 py-6 text-xs font-semibold text-slate-500 sm:flex-row">
          <p>StudyLens • Deliberate camera study support for permitted learning.</p>
          <p>OCR runs in-browser • Answers and history persist in PostgreSQL</p>
        </div>
      </footer>

      <SettingsPanel
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        apiKey={apiKey}
        onApiKeyChange={updateApiKey}
        model={model}
        onModelChange={updateModel}
        serverAiConfigured={serverAiConfigured}
      />
    </div>
  );
}
