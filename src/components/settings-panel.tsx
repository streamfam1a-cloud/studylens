"use client";

import { useEffect, useState } from "react";
import { Check, Cpu, Eye, KeyRound, ShieldCheck, X } from "lucide-react";

interface SettingsPanelProps {
  open: boolean;
  onClose: () => void;
  apiKey: string;
  onApiKeyChange: (value: string) => void;
  model: string;
  onModelChange: (value: string) => void;
  serverAiConfigured: boolean;
}

const MODEL_PRESETS = ["gpt-4o-mini", "gpt-4o", "gpt-4.1-mini", "o4-mini"];

export function SettingsPanel({
  open,
  onClose,
  apiKey,
  onApiKeyChange,
  model,
  onModelChange,
  serverAiConfigured,
}: SettingsPanelProps) {
  const [visibleKey, setVisibleKey] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/45 p-0 backdrop-blur-sm sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label="AI and camera settings">
      <button type="button" className="absolute inset-0 cursor-default" aria-label="Close settings" onClick={onClose} />
      <section className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[2rem] bg-white p-5 shadow-2xl sm:rounded-[2rem] sm:p-7">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-black uppercase tracking-[0.16em] text-cyan-700">Intelligence connection</p>
            <h2 className="mt-1 text-2xl font-black tracking-tight text-slate-950">AI settings</h2>
          </div>
          <button type="button" onClick={onClose} className="inline-flex h-10 w-10 flex-none items-center justify-center rounded-full border border-slate-200 text-slate-700 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-100" aria-label="Close">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5">
          <div className={`rounded-2xl border p-4 ${serverAiConfigured ? "border-emerald-200 bg-emerald-50" : "border-cyan-200 bg-cyan-50"}`}>
            <div className="flex gap-3">
              {serverAiConfigured ? <Check className="mt-0.5 h-5 w-5 flex-none text-emerald-700" /> : <Cpu className="mt-0.5 h-5 w-5 flex-none text-cyan-700" />}
              <div className="text-sm leading-6">
                <p className="font-black text-slate-950">{serverAiConfigured ? "Server AI is connected" : "Local engine + knowledge lookup active"}</p>
                <p className="text-slate-700">
                  {serverAiConfigured
                    ? "The deployment already provides an OpenAI-compatible model. A browser key is optional."
                    : "Math, coordinates, OCR, history, and factual knowledge lookup work without a key. Add a vision-capable AI key for arbitrary written and diagram questions."}
                </p>
              </div>
            </div>
          </div>

          <label className="block">
            <span className="mb-2 flex items-center gap-2 text-sm font-black text-slate-900">
              <KeyRound className="h-4 w-4 text-slate-500" /> Browser API key <span className="font-medium text-slate-400">(optional)</span>
            </span>
            <div className="relative">
              <input
                type={visibleKey ? "text" : "password"}
                value={apiKey}
                onChange={(event) => onApiKeyChange(event.target.value)}
                placeholder="sk-... or your provider key"
                autoComplete="off"
                spellCheck={false}
                className="min-h-12 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 pr-20 font-mono text-sm outline-none transition focus:border-cyan-400 focus:bg-white focus:ring-4 focus:ring-cyan-100"
              />
              <button
                type="button"
                onClick={() => setVisibleKey((value) => !value)}
                className="absolute right-2 top-1/2 inline-flex h-9 -translate-y-1/2 items-center rounded-xl px-3 text-xs font-black text-cyan-800 transition hover:bg-cyan-100"
              >
                <Eye className="mr-1.5 h-4 w-4" /> {visibleKey ? "Hide" : "Show"}
              </button>
            </div>
            <p className="mt-2 text-xs leading-5 text-slate-500">
              The key is stored only in this browser’s localStorage and sent to the app’s analysis route for the current request. Never use a shared or public device for a private key.
            </p>
          </label>

          <label className="block">
            <span className="mb-2 block text-sm font-black text-slate-900">Vision/chat model</span>
            <input
              type="text"
              list="model-presets"
              value={model}
              onChange={(event) => onModelChange(event.target.value)}
              placeholder="gpt-4o-mini"
              className="min-h-12 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 text-sm outline-none transition focus:border-cyan-400 focus:bg-white focus:ring-4 focus:ring-cyan-100"
            />
            <datalist id="model-presets">
              {MODEL_PRESETS.map((preset) => <option key={preset} value={preset} />)}
            </datalist>
            <p className="mt-2 text-xs leading-5 text-slate-500">Use a model that accepts image input for camera and diagram interpretation. Server provider URL and key are configured through environment variables.</p>
          </label>

          <div className="rounded-2xl bg-slate-950 p-4 text-sm leading-6 text-slate-200">
            <p className="mb-1 flex items-center gap-2 font-black text-white"><ShieldCheck className="h-4 w-4 text-cyan-300" /> Appropriate study use</p>
            This tool is designed for practice, homework review, and permitted open materials. It intentionally uses deliberate captures—not hidden continuous scrolling or automatic test overlaying.
          </div>

          <button type="button" onClick={onClose} className="min-h-12 w-full rounded-2xl bg-cyan-600 px-5 text-sm font-black text-white transition hover:-translate-y-0.5 hover:bg-cyan-500 focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-100">
            Done
          </button>
        </div>
      </section>
    </div>
  );
}
