"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Phase = "start" | "starting" | "scanning" | "reading" | "error";

const FAST_MS = 3500; // how often it looks while you are pointing at something
const SLOW_MS = 12000; // how often once the answer has stopped changing
const MAX_READS = 400; // safety cap per session

function isBlank(video: HTMLVideoElement, canvas: HTMLCanvasElement) {
  canvas.width = 32;
  canvas.height = 18;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return false;
  ctx.drawImage(video, 0, 0, 32, 18);
  const d = ctx.getImageData(0, 0, 32, 18).data;
  let sum = 0;
  let sum2 = 0;
  const n = d.length / 4;
  for (let i = 0; i < d.length; i += 4) {
    const g = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
    sum += g;
    sum2 += g * g;
  }
  const mean = sum / n;
  return Math.sqrt(Math.max(0, sum2 / n - mean * mean)) < 2.5; // covered lens or pitch black
}

export default function Scanner() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const smallRef = useRef<HTMLCanvasElement | null>(null);
  const bigRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const phaseRef = useRef<Phase>("start");
  const busyRef = useRef(false);
  const forceRef = useRef(false);
  const nextAtRef = useRef(0);
  const lastSigRef = useRef("");
  const sameCountRef = useRef(0);
  const readsRef = useRef(0);

  const [phase, setPhase] = useState<Phase>("start");
  const [answer, setAnswer] = useState("");
  const [steps, setSteps] = useState<string[]>([]);
  const [showSteps, setShowSteps] = useState(false);
  const [notice, setNotice] = useState("");
  const [looking, setLooking] = useState(false);
  const [seen, setSeen] = useState("");
  const [label, setLabel] = useState("");

  const setPhaseBoth = (p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  };

  const flash = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice((current) => (current === message ? "" : current)), 4500);
  };

  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
    return () => streamRef.current?.getTracks().forEach((t) => t.stop());
  }, []);

  const read = useCallback(async (manual: boolean) => {
    const video = videoRef.current;
    if (!video || busyRef.current || !video.videoWidth) return;
    if (!bigRef.current) bigRef.current = document.createElement("canvas");
    const scale = Math.min(1, 1600 / Math.max(video.videoWidth, video.videoHeight));
    const w = Math.round(video.videoWidth * scale);
    const h = Math.round(video.videoHeight * scale);
    bigRef.current.width = w;
    bigRef.current.height = h;
    const ctx = bigRef.current.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, w, h);
    const imageData = bigRef.current.toDataURL("image/jpeg", 0.85);

    busyRef.current = true;
    readsRef.current += 1;
    setPhaseBoth("reading");
    let nextIn = FAST_MS;
    try {
      const res = await fetch("/api/solve", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ imageData }),
      });
      const json = (await res.json()) as {
        found?: boolean;
        answer?: string;
        steps?: string[];
        seen?: string;
        label?: string;
        error?: string;
        message?: string;
      };
      if (json.error === "no_key") {
        flash("AI key not connected yet.");
        nextIn = 30000;
      } else if (json.error) {
        flash(json.message ? `AI error: ${json.message}` : "Couldn't read that. Trying again…");
        nextIn = 8000;
      } else if (json.found && json.answer) {
        setLooking(false);
        const sig = `${json.answer}|${json.steps?.[0] ?? ""}`;
        if (sig === lastSigRef.current) {
          sameCountRef.current += 1;
        } else {
          sameCountRef.current = 0;
          lastSigRef.current = sig;
          setNotice("");
          setAnswer(json.answer);
          setLabel(json.label ?? "");
          setSteps(json.steps ?? []);
          setShowSteps(false);
        }
        if (sameCountRef.current >= 2) nextIn = SLOW_MS;
      } else {
        setLooking(true);
        setSeen(json.seen ?? "");
        if (manual) flash("No question found. Fill the screen with it and tap again.");
      }
    } catch {
      flash("No connection.");
      nextIn = 8000;
    } finally {
      nextAtRef.current = Date.now() + nextIn;
      busyRef.current = false;
      setPhaseBoth("scanning");
    }
  }, []);

  const running = phase === "scanning" || phase === "reading";

  // Once the camera is on, look at it every few seconds and read whatever question is in view.
  useEffect(() => {
    if (!running) return;
    nextAtRef.current = Date.now() + 1200;
    const id = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || video.readyState < 2 || !video.videoWidth) return;
      if (busyRef.current || document.hidden) return;
      const manual = forceRef.current;
      if (!manual) {
        if (Date.now() < nextAtRef.current) return;
        if (readsRef.current >= MAX_READS) return;
        if (!smallRef.current) smallRef.current = document.createElement("canvas");
        if (isBlank(video, smallRef.current)) return;
      }
      forceRef.current = false;
      void read(manual);
    }, 500);
    return () => window.clearInterval(id);
  }, [running, read]);

  const openCamera = (constraints: MediaStreamConstraints, ms: number) =>
    new Promise<MediaStream>((resolve, reject) => {
      let settled = false;
      const timer = window.setTimeout(() => {
        settled = true;
        reject(new Error("timeout"));
      }, ms);
      navigator.mediaDevices.getUserMedia(constraints).then(
        (stream) => {
          if (settled) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          settled = true;
          window.clearTimeout(timer);
          resolve(stream);
        },
        (error) => {
          if (settled) return;
          settled = true;
          window.clearTimeout(timer);
          reject(error);
        },
      );
    });

  const start = async () => {
    setPhaseBoth("starting");
    setNotice("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setNotice("This browser can't open the camera.");
      setPhaseBoth("error");
      return;
    }
    try {
      let stream: MediaStream;
      try {
        stream = await openCamera(
          { video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false },
          12000,
        );
      } catch (first) {
        if (first instanceof DOMException && first.name === "NotAllowedError") throw first;
        stream = await openCamera({ video: true, audio: false }, 12000);
      }
      streamRef.current = stream;
      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        void video.play().catch(() => undefined);
      }
      setPhaseBoth("scanning");
    } catch (error) {
      const name = error instanceof DOMException ? error.name : error instanceof Error ? error.message : "";
      if (name === "NotAllowedError" || name === "SecurityError") {
        setNotice("Camera is blocked. Click the camera icon in the address bar, choose Allow, then try again.");
      } else if (name === "NotFoundError" || name === "OverconstrainedError") {
        setNotice("No camera found on this device.");
      } else if (name === "NotReadableError" || name === "AbortError") {
        setNotice("The camera is busy. Close other apps or tabs using it, then try again.");
      } else {
        setNotice("The camera didn't respond. Look for an Allow pop-up near the address bar, or close other tabs using the camera, then try again.");
      }
      setPhaseBoth("error");
    }
  };

  const rescan = () => {
    readsRef.current = 0;
    sameCountRef.current = 0;
    forceRef.current = true;
  };

  const status =
    phase === "reading"
      ? "Reading…"
      : looking
        ? `Saw: ${seen || "nothing readable"}`
        : answer
          ? ""
          : "Point at a question";

  return (
    <main className="fixed inset-0 overflow-hidden bg-black text-white">
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        onClick={rescan}
        className="absolute inset-0 h-full w-full object-cover"
      />

      {(phase === "start" || phase === "starting" || phase === "error") && (
        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-5 bg-black px-8 text-center">
          <h1 className="text-3xl font-bold">StudyLens</h1>
          <button
            onClick={start}
            disabled={phase === "starting"}
            className="rounded-2xl bg-cyan-500 px-10 py-4 text-lg font-semibold text-black disabled:opacity-60"
          >
            {phase === "starting" ? "Starting…" : phase === "error" ? "Try again" : "Start camera"}
          </button>
          <p className="max-w-xs text-xs text-slate-400">For practice, homework review and permitted study use.</p>
          {notice && <p className="max-w-xs text-sm text-amber-300">{notice}</p>}
        </div>
      )}

      {phase !== "start" && phase !== "starting" && phase !== "error" && (
        <>
          <div
            className="pointer-events-none absolute left-1/2 top-[18%] h-[42%] w-[88%] -translate-x-1/2 rounded-3xl border-2 border-white/40"
            aria-hidden
          />
          {(status || notice) && (
            <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-center px-4 pt-[max(1rem,env(safe-area-inset-top))]">
              <span className="rounded-full bg-black/60 px-4 py-1.5 text-sm backdrop-blur">{notice || status}</span>
              <span className="ml-2 self-center text-[10px] text-white/50">v8</span>
            </div>
          )}
          {answer && (
            <div
              className="absolute inset-x-0 bottom-0 z-10 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
              onClick={() => steps.length && setShowSteps((v) => !v)}
            >
              <div className="rounded-3xl bg-black/85 p-5 shadow-2xl backdrop-blur">
                {label && <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-white/60">Answer for {label}</p>}
                <p className="max-h-[45vh] overflow-y-auto whitespace-pre-line text-xl font-bold leading-snug text-cyan-300 [overflow-wrap:anywhere]">{answer}</p>
                {showSteps && (
                  <ol className="mt-3 max-h-[35vh] list-decimal space-y-1 overflow-y-auto pl-5 text-sm text-slate-200">
                    {steps.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ol>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </main>
  );
}
