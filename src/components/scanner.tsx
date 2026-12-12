"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Tbl = { title: string; headers: string[]; rows: string[][] };
type Dgm = {
  title: string;
  nodes: { id: string; label: string; x: number; y: number }[];
  edges: { from: string; to: string; label?: string }[];
  highlight: string[];
};

function DiagramView({ d }: { d: Dgm }) {
  const W = 100;
  const H = 60;
  const byId = new Map(d.nodes.map((n) => [n.id, n]));
  const hi = new Set(d.highlight);
  const bh = 6;
  const wOf = (n: { label: string }) => Math.min(34, Math.max(11, n.label.length * 1.55 + 3));
  return (
    <svg viewBox={`-4 -4 ${W + 8} ${H + 8}`} className="w-full rounded-xl bg-white/5">
      <defs>
        <marker id="ah" markerWidth="5" markerHeight="5" refX="4.5" refY="2.5" orient="auto">
          <path d="M0,0 L5,2.5 L0,5 z" fill="#94a3b8" />
        </marker>
        <marker id="ahc" markerWidth="5" markerHeight="5" refX="4.5" refY="2.5" orient="auto">
          <path d="M0,0 L5,2.5 L0,5 z" fill="#f87171" />
        </marker>
      </defs>
      {d.edges.map((e, i) => {
        const a = byId.get(e.from);
        const b = byId.get(e.to);
        if (!a || !b) return null;
        const crit = hi.has(e.from) && hi.has(e.to);
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.hypot(dx, dy) || 1;
        const ka = Math.min(wOf(a) / 2 / Math.abs(dx || 1e-6), bh / 2 / Math.abs(dy || 1e-6));
        const kb = Math.min(wOf(b) / 2 / Math.abs(dx || 1e-6), bh / 2 / Math.abs(dy || 1e-6));
        return (
          <g key={i}>
            <line
              x1={a.x + dx * ka}
              y1={a.y + dy * ka}
              x2={b.x - dx * kb}
              y2={b.y - dy * kb}
              stroke={crit ? "#f87171" : "#94a3b8"}
              strokeWidth={crit ? 0.9 : 0.5}
              markerEnd={`url(#${crit ? "ahc" : "ah"})`}
            />
            {e.label && (
              <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 - 0.8} fontSize="2.6" fill="#cbd5e1" textAnchor="middle">
                {e.label}
              </text>
            )}
            <title>{`${e.from} to ${e.to} ${len}`}</title>
          </g>
        );
      })}
      {d.nodes.map((n) => (
        <g key={n.id}>
          <rect
            x={n.x - wOf(n) / 2}
            y={n.y - bh / 2}
            width={wOf(n)}
            height={bh}
            rx="1.2"
            fill={hi.has(n.id) ? "#7f1d1d" : "#0f172a"}
            stroke={hi.has(n.id) ? "#f87171" : "#22d3ee"}
            strokeWidth="0.5"
          />
          <text x={n.x} y={n.y + 0.9} fontSize={wOf(n) > 14 ? 2.3 : 2.8} fill="#fff" textAnchor="middle">
            {n.label}
          </text>
        </g>
      ))}
    </svg>
  );
}

type Saved = {
  id: string;
  label: string;
  answer: string;
  steps: string[];
  formulas: string[];
  tables: Tbl[];
  diagram: Dgm | null;
  t: number;
};

const HKEY = "studylens-history-v1";

function loadHistory(): Saved[] {
  try {
    const raw = localStorage.getItem(HKEY);
    const v = raw ? (JSON.parse(raw) as Saved[]) : [];
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function saveHistory(list: Saved[]) {
  try {
    localStorage.setItem(HKEY, JSON.stringify(list.slice(0, 120)));
  } catch {
    /* storage full or blocked: ignore */
  }
}

type Phase = "start" | "starting" | "scanning" | "reading" | "error";

const FAST_MS = 3500; // how often it looks while you are pointing at something
const SLOW_MS = 25000; // how often once the answer has stopped changing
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

function grabGray(video: HTMLVideoElement, canvas: HTMLCanvasElement): Uint8Array | null {
  canvas.width = 32;
  canvas.height = 18;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(video, 0, 0, 32, 18);
  const d = ctx.getImageData(0, 0, 32, 18).data;
  const out = new Uint8Array(d.length / 4);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) out[j] = (d[i] * 77 + d[i + 1] * 150 + d[i + 2] * 29) >> 8;
  return out;
}

function meanDiff(a: Uint8Array, b: Uint8Array) {
  let t = 0;
  for (let i = 0; i < a.length; i++) t += Math.abs(a[i] - b[i]);
  return t / a.length;
}

export default function Scanner() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const smallRef = useRef<HTMLCanvasElement | null>(null);
  const bigRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const phaseRef = useRef<Phase>("start");
  const busyRef = useRef(false);
  const forceRef = useRef(false);
  const prevGrayRef = useRef<Uint8Array | null>(null);
  const readGrayRef = useRef<Uint8Array | null>(null);
  const stableRef = useRef(0);
  const lastReadAtRef = useRef(0);
  const nextAtRef = useRef(0);
  const lastSigRef = useRef("");
  const sameCountRef = useRef(0);
  const readsRef = useRef(0);

  const [phase, setPhase] = useState<Phase>("start");
  const [answer, setAnswer] = useState("");
  const [steps, setSteps] = useState<string[]>([]);
  const [showSteps, setShowSteps] = useState(false);
  const [formulas, setFormulas] = useState<string[]>([]);
  const [tables, setTables] = useState<Tbl[]>([]);
  const [diagram, setDiagram] = useState<Dgm | null>(null);
  const showRef = useRef(false);
  const [history, setHistory] = useState<Saved[]>([]);
  const [showHist, setShowHist] = useState(false);
  const [black, setBlack] = useState(false);
  const [zoomCaps, setZoomCaps] = useState<{ min: number; max: number; step: number; value: number } | null>(null);
  const [focusNote, setFocusNote] = useState("");
  const [shape, setShape] = useState<"auto" | "16:9" | "4:3">("auto");
  const [effShape, setEffShape] = useState<"16:9" | "4:3">("16:9");
  const shapeRef = useRef<"auto" | "16:9" | "4:3">("auto");
  const effShapeRef = useRef<"16:9" | "4:3">("16:9");
  const cutNoteAtRef = useRef(0);
  const applyShapeRef = useRef<((sh: "16:9" | "4:3") => Promise<void>) | null>(null);
  const blackTicksRef = useRef(0);
  useEffect(() => {
    showRef.current = showSteps || showHist;
  }, [showSteps, showHist]);
  useEffect(() => {
    const id = window.setTimeout(() => {
      setHistory(loadHistory());
      try {
        const v = localStorage.getItem("sl-shape");
        if (v === "16:9" || v === "4:3" || v === "auto") {
          shapeRef.current = v;
          setShape(v);
          effShapeRef.current = v === "4:3" ? "4:3" : "16:9";
          setEffShape(effShapeRef.current);
        }
      } catch {
        /* ignore */
      }
    }, 0);
    return () => window.clearTimeout(id);
  }, []);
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
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    const grab = (sx: number, sy: number, sw: number, sh: number, max: number, q: number) => {
      const k = Math.min(1, max / Math.max(sw, sh));
      const cv = bigRef.current as HTMLCanvasElement;
      cv.width = Math.round(sw * k);
      cv.height = Math.round(sh * k);
      const cx = cv.getContext("2d");
      if (!cx) return "";
      cx.drawImage(video, sx, sy, sw, sh, 0, 0, cv.width, cv.height);
      return cv.toDataURL("image/jpeg", q);
    };
    const imageData = grab(0, 0, vw, vh, 1600, 0.85);
    if (!imageData) return;
    // Zoomed halves (with overlap) so small print and table digits are read accurately.
    const crops =
      vh >= vw
        ? [grab(0, 0, vw, vh * 0.56, 1500, 0.85), grab(0, vh * 0.44, vw, vh * 0.56, 1500, 0.85)]
        : [grab(0, 0, vw * 0.56, vh, 1500, 0.85), grab(vw * 0.44, 0, vw * 0.56, vh, 1500, 0.85)];

    busyRef.current = true;
    readsRef.current += 1;
    setPhaseBoth("reading");
    let nextIn = FAST_MS;
    try {
      const res = await fetch("/api/solve", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ imageData, crops }),
      });
      const json = (await res.json()) as {
        found?: boolean;
        answer?: string;
        steps?: string[];
        formulas?: string[];
        tables?: Tbl[];
        diagram?: Dgm | null;
        seen?: string;
        label?: string;
        cutOff?: boolean;
        error?: string;
        message?: string;
      };
      if (json.cutOff && Date.now() - cutNoteAtRef.current > 25000) {
        cutNoteAtRef.current = Date.now();
        if (shapeRef.current === "auto" && effShapeRef.current === "16:9") {
          flash("Part of the question was cut off. Switched to a taller picture.");
          void applyShapeRef.current?.("4:3");
        } else {
          flash("Part of the question is cut off. Move the phone back or scroll the exam.");
        }
      }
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
          setFormulas(json.formulas ?? []);
          setTables(json.tables ?? []);
          setDiagram(json.diagram ?? null);
          const item: Saved = {
            id: `${Date.now()}`,
            label: json.label || "Question",
            answer: json.answer,
            steps: json.steps ?? [],
            formulas: json.formulas ?? [],
            tables: json.tables ?? [],
            diagram: json.diagram ?? null,
            t: Date.now(),
          };
          setHistory((prev) => {
            const next = [item, ...prev.filter((h) => h.label !== item.label)];
            saveHistory(next);
            return next;
          });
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
      if (busyRef.current || document.hidden || showRef.current) return;
      const manual = forceRef.current;
      if (!smallRef.current) smallRef.current = document.createElement("canvas");
      const g = grabGray(video, smallRef.current);
      if (g) {
        let sm = 0;
        let sm2 = 0;
        for (let i = 0; i < g.length; i++) {
          sm += g[i];
          sm2 += g[i] * g[i];
        }
        const mu = sm / g.length;
        const dark = Math.sqrt(Math.max(0, sm2 / g.length - mu * mu)) < 2.5;
        blackTicksRef.current = dark ? blackTicksRef.current + 1 : 0;
        const isBlack = blackTicksRef.current >= 10;
        setBlack((prev) => (prev === isBlack ? prev : isBlack));
      }
      let viewChanged = false;
      if (g) {
        const prev = prevGrayRef.current;
        stableRef.current = prev && meanDiff(g, prev) < 7 ? stableRef.current + 1 : 0;
        prevGrayRef.current = g;
        const last = readGrayRef.current;
        // The page moved to something new and then held still: read it right away.
        viewChanged = !!last && meanDiff(g, last) > 12 && stableRef.current >= 2 && Date.now() - lastReadAtRef.current > 2500;
      }
      if (!manual && !viewChanged) {
        if (Date.now() < nextAtRef.current) return;
        if (readsRef.current >= MAX_READS) return;
        if (isBlank(video, smallRef.current)) return;
      }
      if (viewChanged) sameCountRef.current = 0;
      readGrayRef.current = g;
      lastReadAtRef.current = Date.now();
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

  const attachStream = async (stream: MediaStream) => {
    const video = videoRef.current;
    if (!video) return false;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = stream;
    video.srcObject = stream;
    void video.play().catch(() => undefined);
    // Ask the camera for continuous auto focus and exposure, and find out whether it can zoom.
    try {
      const track = stream.getVideoTracks()[0];
      const caps = (track?.getCapabilities?.() ?? {}) as Record<string, unknown>;
      const adv: Record<string, unknown>[] = [];
      const fm = caps.focusMode as string[] | undefined;
      if (fm?.includes("continuous")) adv.push({ focusMode: "continuous" });
      const em = caps.exposureMode as string[] | undefined;
      if (em?.includes("continuous")) adv.push({ exposureMode: "continuous" });
      if (adv.length) {
        await track.applyConstraints({ advanced: adv } as unknown as MediaTrackConstraints).catch(() => undefined);
      }
      setFocusNote(fm?.includes("continuous") ? "Auto focus on" : "");
      const z = caps.zoom as { min: number; max: number; step?: number } | undefined;
      if (z && typeof z.max === "number" && z.max > z.min) {
        // Start fully zoomed out (widest view) so the whole question fits in the picture.
        await track.applyConstraints({ advanced: [{ zoom: z.min }] } as unknown as MediaTrackConstraints).catch(() => undefined);
        setZoomCaps({ min: z.min, max: z.max, step: z.step || 0.1, value: z.min });
      } else {
        setZoomCaps(null);
      }
    } catch {
      setZoomCaps(null);
    }
    for (let i = 0; i < 20; i++) {
      if (video.readyState >= 2 && video.videoWidth > 0) return true;
      await new Promise((r) => setTimeout(r, 200));
    }
    return false;
  };

  const setZoom = (v: number) => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    void track
      .applyConstraints({ advanced: [{ zoom: v }] } as unknown as MediaTrackConstraints)
      .catch(() => undefined);
    setZoomCaps((c) => (c ? { ...c, value: v } : c));
  };

  const sizeFor = (sh: "16:9" | "4:3") => (sh === "4:3" ? { width: { ideal: 2560 }, height: { ideal: 1920 } } : { width: { ideal: 2560 }, height: { ideal: 1440 } });
  // Re-open the same camera with a different picture shape (4:3 uses the whole sensor, so more of the scene fits).
  const applyShape = async (sh: "16:9" | "4:3") => {
    effShapeRef.current = sh;
    setEffShape(sh);
    const track = streamRef.current?.getVideoTracks()[0];
    const id = track?.getSettings().deviceId;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    const cams: MediaStreamConstraints[] = [
      { video: { ...(id ? { deviceId: { exact: id } } : { facingMode: { ideal: "environment" } }), ...sizeFor(sh) }, audio: false },
      { video: id ? { deviceId: { exact: id } } : true, audio: false },
    ];
    for (const c of cams) {
      try {
        const stream = await openCamera(c, 12000);
        await attachStream(stream);
        blackTicksRef.current = 0;
        setBlack(false);
        return;
      } catch {
        /* try next */
      }
    }
    setNotice("Couldn't change the picture shape. Close the app fully and reopen it.");
  };
  const chooseShape = (v: "auto" | "16:9" | "4:3") => {
    shapeRef.current = v;
    setShape(v);
    try {
      localStorage.setItem("sl-shape", v);
    } catch {
      /* ignore */
    }
    const eff = v === "4:3" ? "4:3" : "16:9";
    if (eff !== effShapeRef.current) void applyShape(eff);
    else effShapeRef.current = eff;
  };
  useEffect(() => {
    applyShapeRef.current = applyShape;
  });
  const cycleShape = () => chooseShape(shape === "auto" ? "16:9" : shape === "16:9" ? "4:3" : "auto");

  const switchCamera = async () => {
    try {
      const devs = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput");
      if (devs.length < 2) {
        setNotice("Only one camera found on this device.");
        window.setTimeout(() => setNotice(""), 3000);
        return;
      }
      const cur = streamRef.current?.getVideoTracks()[0]?.getSettings().deviceId;
      const idx = Math.max(0, devs.findIndex((d) => d.deviceId === cur));
      // Many phones cannot open a second camera while the first is still open, so release it first.
      streamRef.current?.getTracks().forEach((t) => t.stop());
      const curDev = devs[idx];
      const curFront = /front|user/i.test(curDev?.label ?? "");
      const order = devs.map((_, k) => devs[(idx + 1 + k) % devs.length]).filter((d) => curFront || d === curDev || !/front|user/i.test(d.label)); // back cameras only, original last
      for (const d of order) {
        for (const size of [sizeFor(effShapeRef.current), {}]) {
          try {
            const stream = await openCamera({ video: { deviceId: { exact: d.deviceId }, ...size }, audio: false }, 12000);
            await attachStream(stream);
            blackTicksRef.current = 0;
            setBlack(false);
            setNotice(d.label ? "Camera: " + d.label : "Camera switched");
            window.setTimeout(() => setNotice(""), 3500);
            return;
          } catch {
            /* try the next option */
          }
        }
      }
      setNotice("Couldn't open any camera. Close the app fully and reopen it.");
      window.setTimeout(() => setNotice(""), 4500);
    } catch {
      setNotice("Couldn't switch camera. Close the app fully and reopen it.");
      window.setTimeout(() => setNotice(""), 4500);
    }
  };

  const start = async () => {
    setPhaseBoth("starting");
    setNotice("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setNotice("This browser can't open the camera.");
      setPhaseBoth("error");
      return;
    }
    try {
      const attempts: MediaStreamConstraints[] = [
        { video: { facingMode: { ideal: "environment" }, ...sizeFor(effShapeRef.current) }, audio: false },
        { video: true, audio: false },
        { video: { facingMode: "user" }, audio: false },
      ];
      let ok = false;
      let lastErr: unknown = null;
      for (const c of attempts) {
        try {
          const stream = await openCamera(c, 12000);
          if (await attachStream(stream)) {
            ok = true;
            break;
          }
          stream.getTracks().forEach((t) => t.stop());
        } catch (e) {
          lastErr = e;
          if (e instanceof DOMException && e.name === "NotAllowedError") throw e;
        }
      }
      if (!ok) throw lastErr ?? new Error("no picture");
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

  const dismiss = () => {
    setAnswer("");
    setLabel("");
    setSteps([]);
    setFormulas([]);
    setTables([]);
    setDiagram(null);
    setLooking(false);
    setSeen("");
    lastSigRef.current = "";
    sameCountRef.current = 0;
    readGrayRef.current = null;
    nextAtRef.current = Date.now() + 1500;
  };

  const rescan = () => {
    readsRef.current = 0;
    sameCountRef.current = 0;
    forceRef.current = true;
  };

  const status =
    black
      ? "Camera shows black. Tap Switch camera"
      : phase === "reading"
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
        className="absolute inset-0 h-full w-full object-contain"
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
              <span className="ml-2 self-center text-[10px] text-white/50">v18</span>
            </div>
          )}
          {answer && (
            <div className="absolute inset-x-0 bottom-0 z-10 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <div className="rounded-3xl bg-black/85 p-5 shadow-2xl backdrop-blur">
                <div className="mb-1 flex items-center justify-between gap-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-white/60">{label ? `Answer for ${label}` : "Answer"}</p>
                  <button onClick={dismiss} aria-label="Clear answer and scan the next question" className="rounded-full bg-white/20 px-4 py-1.5 text-sm font-bold">
                    Next ✕
                  </button>
                </div>
                <p className="max-h-[38vh] overflow-y-auto whitespace-pre-line text-xl font-bold leading-snug text-cyan-300 [overflow-wrap:anywhere]">{answer}</p>
                {(steps.length > 0 || formulas.length > 0 || tables.length > 0 || diagram) && (
                  <button
                    onClick={() => setShowSteps(true)}
                    className="mt-3 w-full rounded-xl bg-white/15 py-2.5 text-sm font-semibold"
                  >
                    Show working, formulas{tables.length ? ", tables" : ""}{diagram ? " and diagram" : ""}
                  </button>
                )}
              </div>
            </div>
          )}
          {!showHist && !showSteps && (
            <button
              onClick={() => void switchCamera()}
              className="absolute left-3 top-[calc(max(1rem,env(safe-area-inset-top))+2.6rem)] z-20 rounded-full bg-black/60 px-4 py-1.5 text-sm font-semibold backdrop-blur"
            >
              Switch camera
            </button>
          )}
          {!showHist && !showSteps && (
            <button
              onClick={cycleShape}
              className="absolute left-3 top-[calc(max(1rem,env(safe-area-inset-top))+7.8rem)] z-20 rounded-full bg-black/60 px-4 py-1.5 text-sm font-semibold backdrop-blur"
            >
              Shape: {shape === "auto" ? `Auto (${effShape})` : shape}
            </button>
          )}
          {zoomCaps && !showHist && !showSteps && (
            <label className="absolute left-3 top-[calc(max(1rem,env(safe-area-inset-top))+5.2rem)] z-20 flex w-44 items-center gap-2 rounded-full bg-black/60 px-3 py-1.5 text-xs font-semibold backdrop-blur">
              Zoom
              <input
                type="range"
                min={zoomCaps.min}
                max={zoomCaps.max}
                step={zoomCaps.step}
                value={zoomCaps.value}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="w-full"
                aria-label="Camera zoom"
              />
            </label>
          )}
          {focusNote && !showHist && !showSteps && (
            <span className="absolute right-3 top-[calc(max(1rem,env(safe-area-inset-top))+5.2rem)] z-20 rounded-full bg-black/60 px-3 py-1 text-xs backdrop-blur">
              {focusNote}
            </span>
          )}
          {history.length > 0 && !showHist && !showSteps && (
            <button
              onClick={() => setShowHist(true)}
              className="absolute right-3 top-[calc(max(1rem,env(safe-area-inset-top))+2.6rem)] z-20 rounded-full bg-black/60 px-4 py-1.5 text-sm font-semibold backdrop-blur"
            >
              History ({history.length})
            </button>
          )}
          {showHist && (
            <div className="absolute inset-0 z-30 overflow-y-auto bg-black px-4 pb-24 pt-[max(1rem,env(safe-area-inset-top))]">
              <div className="sticky top-0 z-10 -mx-4 mb-3 flex items-center justify-between bg-black px-4 py-2">
                <span className="text-sm font-semibold text-white/70">Saved answers ({history.length})</span>
                <button onClick={() => setShowHist(false)} className="rounded-full bg-cyan-500 px-5 py-2 text-sm font-bold text-black">
                  Close
                </button>
              </div>
              <div className="space-y-3">
                {history.map((h) => (
                  <button
                    key={h.id}
                    onClick={() => {
                      setLabel(h.label);
                      setAnswer(h.answer);
                      setSteps(h.steps);
                      setFormulas(h.formulas);
                      setTables(h.tables);
                      setDiagram(h.diagram);
                      setShowHist(false);
                      setShowSteps(true);
                    }}
                    className="block w-full rounded-2xl bg-white/10 p-4 text-left"
                  >
                    <p className="text-xs font-semibold uppercase tracking-wide text-white/50">
                      {h.label} · {new Date(h.t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </p>
                    <p className="mt-1 line-clamp-4 whitespace-pre-line font-bold text-cyan-300">{h.answer}</p>
                    <p className="mt-2 text-xs text-white/50">Tap to open the working</p>
                  </button>
                ))}
              </div>
              <button
                onClick={() => {
                  saveHistory([]);
                  setHistory([]);
                  setShowHist(false);
                }}
                className="mt-6 w-full rounded-xl bg-white/10 py-3 text-sm text-red-300"
              >
                Clear all saved answers
              </button>
            </div>
          )}
          {showSteps && (
            <div className="absolute inset-0 z-30 overflow-y-auto bg-black px-4 pb-24 pt-[max(1rem,env(safe-area-inset-top))]">
              <div className="sticky top-0 z-10 -mx-4 mb-3 flex items-center justify-between bg-black px-4 py-2">
                <span className="text-sm font-semibold text-white/70">{label ? `Working for ${label}` : "Working"}</span>
                <button onClick={() => setShowSteps(false)} className="rounded-full bg-cyan-500 px-5 py-2 text-sm font-bold text-black">
                  Close
                </button>
              </div>
              <p className="mb-4 whitespace-pre-line text-lg font-bold text-cyan-300">{answer}</p>
              {formulas.length > 0 && (
                <section className="mb-5">
                  <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-white/50">Formulas</h2>
                  <ul className="space-y-1 rounded-xl bg-white/5 p-3 font-mono text-sm text-amber-200">
                    {formulas.map((f, i) => (
                      <li key={i}>{f}</li>
                    ))}
                  </ul>
                </section>
              )}
              {steps.length > 0 && (
                <section className="mb-5">
                  <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-white/50">Step by step</h2>
                  <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed text-slate-100">
                    {steps.map((st, i) => (
                      <li key={i} className="[overflow-wrap:anywhere]">
                        {st}
                      </li>
                    ))}
                  </ol>
                </section>
              )}
              {tables.map((t, ti) => (
                <section key={ti} className="mb-5">
                  {t.title && <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-white/50">{t.title}</h2>}
                  <div className="overflow-x-auto rounded-xl border border-white/15">
                    <table className="w-full border-collapse text-center text-xs">
                      {t.headers.length > 0 && (
                        <thead className="bg-white/10">
                          <tr>
                            {t.headers.map((h, i) => (
                              <th key={i} className="border-b border-white/15 px-2 py-1.5 font-semibold">
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                      )}
                      <tbody>
                        {t.rows.map((r, ri) => (
                          <tr key={ri} className="border-t border-white/10">
                            {r.map((c, ci) => (
                              <td key={ci} className="px-2 py-1.5">
                                {c}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              ))}
              {diagram && (
                <section className="mb-5">
                  <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-white/50">{diagram.title || "Diagram"}</h2>
                  <DiagramView d={diagram} />
                  {diagram.highlight.length > 0 && <p className="mt-1 text-xs text-red-300">Red = critical path</p>}
                </section>
              )}
            </div>
          )}
        </>
      )}
    </main>
  );
}
