"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Phase = "start" | "starting" | "scanning" | "reading" | "error";

const TICK_MS = 450;
const STABLE_TICKS = 3; // ~1.3s of holding steady before reading
const MOVE_LIMIT = 7; // average pixel change that counts as "moving"
const NEW_SCENE_LIMIT = 16; // change vs last read that counts as a new question
const MIN_DETAIL = 5; // edge detail needed to count as "text on paper"
const COOLDOWN_MS = 3500;

function grab(video: HTMLVideoElement, canvas: HTMLCanvasElement, w: number, h: number) {
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h).data;
}

function toGray(data: Uint8ClampedArray) {
  const out = new Uint8Array(data.length / 4);
  for (let i = 0, j = 0; i < data.length; i += 4, j++) {
    out[j] = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
  }
  return out;
}

function meanDiff(a: Uint8Array, b: Uint8Array) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
  return sum / a.length;
}

function detail(gray: Uint8Array, w: number, h: number) {
  let sum = 0;
  let n = 0;
  for (let y = 0; y < h; y += 2) {
    for (let x = 1; x < w; x += 2) {
      sum += Math.abs(gray[y * w + x] - gray[y * w + x - 1]);
      n++;
    }
  }
  return sum / Math.max(1, n);
}

export default function Scanner() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const smallRef = useRef<HTMLCanvasElement | null>(null);
  const bigRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const phaseRef = useRef<Phase>("start");
  const prevRef = useRef<Uint8Array | null>(null);
  const lastReadRef = useRef<Uint8Array | null>(null);
  const stableRef = useRef(0);
  const busyRef = useRef(false);
  const lastCallRef = useRef(0);
  const forceRef = useRef(false);

  const [phase, setPhase] = useState<Phase>("start");
  const [answer, setAnswer] = useState("");
  const [steps, setSteps] = useState<string[]>([]);
  const [showSteps, setShowSteps] = useState(false);
  const [notice, setNotice] = useState("");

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

  const read = useCallback(async () => {
    const video = videoRef.current;
    if (!video || busyRef.current) return;
    if (!bigRef.current) bigRef.current = document.createElement("canvas");
    const scale = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight));
    const w = Math.round(video.videoWidth * scale);
    const h = Math.round(video.videoHeight * scale);
    bigRef.current.width = w;
    bigRef.current.height = h;
    const ctx = bigRef.current.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, w, h);
    const imageData = bigRef.current.toDataURL("image/jpeg", 0.82);

    busyRef.current = true;
    lastCallRef.current = Date.now();
    setPhaseBoth("reading");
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
        error?: string;
        message?: string;
      };
      if (json.error === "no_key") {
        flash("AI key not connected yet.");
      } else if (json.error) {
        flash(json.message ? `AI error: ${json.message}` : "Couldn't read that. Try again.");
      } else if (json.found && json.answer) {
        setNotice("");
        setAnswer(json.answer);
        setSteps(json.steps ?? []);
        setShowSteps(false);
      } else {
        flash("No question found. Fill the frame with it and hold steady.");
      }
    } catch {
      flash("No connection.");
    } finally {
      busyRef.current = false;
      setPhaseBoth("scanning");
    }
  }, []);

  // Watch the camera; read automatically once a question is held steady in view.
  useEffect(() => {
    if (phase === "start" || phase === "starting" || phase === "error") return;
    const id = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || video.readyState < 2 || !video.videoWidth) return;
      if (busyRef.current || phaseRef.current !== "scanning") return;
      if (!smallRef.current) smallRef.current = document.createElement("canvas");
      const W = 96;
      const H = Math.max(1, Math.round((W * video.videoHeight) / video.videoWidth));
      const data = grab(video, smallRef.current, W, H);
      if (!data) return;
      const gray = toGray(data);

      const prev = prevRef.current;
      prevRef.current = gray;
      if (!prev || prev.length !== gray.length) return;

      const moving = meanDiff(prev, gray) > MOVE_LIMIT;
      stableRef.current = moving ? 0 : stableRef.current + 1;

      const forced = forceRef.current;
      if (!forced && stableRef.current < STABLE_TICKS) return;
      if (!forced && Date.now() - lastCallRef.current < COOLDOWN_MS) return;

      const last = lastReadRef.current;
      const isNew = !last || last.length !== gray.length || meanDiff(last, gray) > NEW_SCENE_LIMIT;
      const hasText = detail(gray, W, H) > MIN_DETAIL;
      if (!forced && (!isNew || !hasText)) return;

      forceRef.current = false;
      lastReadRef.current = gray;
      void read();
    }, TICK_MS);
    return () => window.clearInterval(id);
  }, [phase, read]);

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
    if (phaseRef.current === "scanning") forceRef.current = true;
  };

  const status =
    phase === "reading" ? "Reading…" : phase === "scanning" ? (answer ? "" : "Hold steady on a question") : "";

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
            </div>
          )}
          {answer && (
            <div
              className="absolute inset-x-0 bottom-0 z-10 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
              onClick={() => steps.length && setShowSteps((v) => !v)}
            >
              <div className="rounded-3xl bg-black/85 p-5 shadow-2xl backdrop-blur">
                <p className="text-2xl font-bold leading-snug text-cyan-300 [overflow-wrap:anywhere]">{answer}</p>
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
