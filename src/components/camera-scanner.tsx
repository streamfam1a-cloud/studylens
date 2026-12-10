"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Aperture,
  Camera,
  CheckCircle2,
  ImagePlus,
  Loader2,
  RefreshCw,
  SwitchCamera,
  Upload,
  X,
} from "lucide-react";
import { resizeImageFile } from "@/lib/image-utils";

type FacingMode = "environment" | "user";

interface CameraScannerProps {
  imageData: string | null;
  onCapture: (dataUrl: string) => void;
  onClear: () => void;
  onNotice: (message: string) => void;
}

export function CameraScanner({ imageData, onCapture, onClear, onNotice }: CameraScannerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const libraryInputRef = useRef<HTMLInputElement | null>(null);
  const [active, setActive] = useState(false);
  const [starting, setStarting] = useState(false);
  const [facingMode, setFacingMode] = useState<FacingMode>("environment");
  const [error, setError] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setActive(false);
  }, []);

  const startCamera = useCallback(
    async (mode: FacingMode = facingMode) => {
      setError(null);
      if (!("mediaDevices" in navigator) || !navigator.mediaDevices?.getUserMedia) {
        setError("This browser does not expose the camera API. Use Choose photo instead.");
        return;
      }

      setStarting(true);
      stopCamera();
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { ideal: mode },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
          },
        });
        streamRef.current = stream;
        setFacingMode(mode);
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play();
        }
        setActive(true);
      } catch (cameraError) {
        const name = cameraError instanceof DOMException ? cameraError.name : "";
        if (name === "NotAllowedError" || name === "SecurityError") {
          setError("Camera permission was blocked. Allow camera access in the browser settings, or choose a photo.");
        } else if (name === "NotFoundError" || name === "OverconstrainedError") {
          setError("No compatible camera was found. You can still upload or take a question photo with the file button.");
        } else if (name === "NotReadableError") {
          setError("The camera is busy in another app or browser tab. Close other camera sessions and retry.");
        } else {
          setError("The camera could not start. Use Choose photo as a reliable fallback.");
        }
        setActive(false);
      } finally {
        setStarting(false);
      }
    },
    [facingMode, stopCamera],
  );

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  useEffect(() => {
    if (imageData) stopCamera();
  }, [imageData, stopCamera]);

  const captureFrame = useCallback(() => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      onNotice("Camera is not ready yet.");
      return;
    }

    const maxDimension = 1600;
    const scale = Math.min(1, maxDimension / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const context = canvas.getContext("2d");
    if (!context) {
      onNotice("This browser could not process the camera frame.");
      return;
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.84);
    onCapture(dataUrl);
    if ("vibrate" in navigator) navigator.vibrate?.(18);
  }, [onCapture, onNotice]);

  const handleFile = useCallback(
    async (file: File | undefined | null) => {
      if (!file || !file.type.startsWith("image/")) {
        onNotice("Please choose an image file.");
        return;
      }
      try {
        const dataUrl = await resizeImageFile(file);
        onCapture(dataUrl);
      } catch {
        onNotice("That image could not be processed.");
      }
    },
    [onCapture, onNotice],
  );

  const retake = useCallback(() => {
    onClear();
    window.setTimeout(() => void startCamera("environment"), 80);
  }, [onClear, startCamera]);

  if (imageData) {
    return (
      <section className="overflow-hidden rounded-[1.75rem] border border-slate-200 bg-slate-950 shadow-[0_18px_50px_rgba(15,23,42,0.18)]">
        <div className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={imageData} alt="Captured study question" className="max-h-[52vh] w-full object-contain" />
          <div className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-emerald-500/95 px-3 py-1.5 text-xs font-black text-white shadow-lg">
            <CheckCircle2 className="h-4 w-4" /> Question frame ready
          </div>
        </div>
        <div className="flex flex-wrap gap-2 bg-white p-3">
          <button
            type="button"
            onClick={retake}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-2xl bg-slate-950 px-4 text-sm font-black text-white transition hover:bg-slate-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-200"
          >
            <RefreshCw className="h-4 w-4" /> Retake
          </button>
          <button
            type="button"
            onClick={() => libraryInputRef.current?.click()}
            className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 text-sm font-black text-slate-800 transition hover:border-cyan-300 hover:bg-cyan-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-100"
          >
            <ImagePlus className="h-4 w-4" /> Different image
          </button>
          <input ref={libraryInputRef} type="file" accept="image/*" className="hidden" onChange={(event) => void handleFile(event.target.files?.[0])} />
        </div>
      </section>
    );
  }

  return (
    <section className="overflow-hidden rounded-[1.75rem] border border-slate-200 bg-slate-950 shadow-[0_18px_50px_rgba(15,23,42,0.18)]">
      <div className="relative aspect-[4/3] w-full overflow-hidden sm:aspect-[16/10]">
        <video ref={videoRef} className={`absolute inset-0 h-full w-full object-cover ${active ? "opacity-100" : "opacity-0"}`} autoPlay muted playsInline />

        {active && (
          <>
            <div className="pointer-events-none absolute inset-0">
              <div className="scan-frame absolute inset-x-6 top-6 bottom-20 rounded-[2rem] border-2 border-white/70 shadow-[0_0_0_999px_rgba(2,6,23,0.18)] sm:inset-x-16 sm:top-10 sm:bottom-24" />
              <div className="scan-line absolute inset-x-10 top-10 h-0.5 rounded-full bg-cyan-300 shadow-[0_0_18px_4px_rgba(103,232,249,0.65)] [--scan-travel:clamp(140px,34vw,300px)] sm:inset-x-20" />
            </div>
            <div className="absolute left-3 top-3 inline-flex items-center gap-2 rounded-full bg-slate-950/70 px-3 py-1.5 text-xs font-black text-white backdrop-blur">
              <Aperture className="h-4 w-4 text-cyan-300" />
              {facingMode === "environment" ? "Back camera" : "Front camera"}
            </div>
            <button
              type="button"
              onClick={stopCamera}
              className="absolute right-3 top-3 inline-flex h-10 w-10 items-center justify-center rounded-full bg-slate-950/70 text-white backdrop-blur transition hover:bg-slate-950 focus:outline-none focus-visible:ring-4 focus-visible:ring-white/30"
              aria-label="Stop camera"
            >
              <X className="h-5 w-5" />
            </button>
          </>
        )}

        {!active && !starting && !error && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-[radial-gradient(circle_at_50%_20%,#164e63_0%,#020617_58%)] p-6 text-center">
            <div className="flex h-20 w-20 items-center justify-center rounded-[1.75rem] bg-white/10 ring-1 ring-white/20">
              <Camera className="h-10 w-10 text-cyan-200" />
            </div>
            <div>
              <h2 className="text-xl font-black text-white sm:text-2xl">Point at a practice question</h2>
              <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-cyan-100/80">
                Open the rear camera, capture one question at a time, extract its text, and review a guided answer.
              </p>
            </div>
            <div className="flex w-full max-w-sm flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={() => void startCamera("environment")}
                className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-cyan-400 px-5 text-sm font-black text-slate-950 shadow-[0_12px_30px_rgba(34,211,238,0.28)] transition hover:-translate-y-0.5 hover:bg-cyan-300 focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-200/50"
              >
                <Camera className="h-5 w-5" /> Open back camera
              </button>
              <button
                type="button"
                onClick={() => libraryInputRef.current?.click()}
                className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-2xl bg-white/10 px-5 text-sm font-black text-white ring-1 ring-white/20 transition hover:-translate-y-0.5 hover:bg-white/15 focus:outline-none focus-visible:ring-4 focus-visible:ring-white/20"
              >
                <Upload className="h-5 w-5" /> Choose photo
              </button>
            </div>
          </div>
        )}

        {starting && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950 p-6 text-center text-white">
            <Loader2 className="h-10 w-10 animate-spin text-cyan-300" />
            <p className="text-sm font-bold text-cyan-100">Requesting camera access…</p>
          </div>
        )}

        {error && !starting && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-slate-950 p-6 text-center">
            <AlertTriangle className="h-10 w-10 text-amber-300" />
            <p className="max-w-md text-sm leading-6 text-slate-200">{error}</p>
            <div className="flex flex-wrap justify-center gap-2">
              <button
                type="button"
                onClick={() => void startCamera("environment")}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-cyan-400 px-4 text-sm font-black text-slate-950 transition hover:bg-cyan-300"
              >
                <RefreshCw className="h-4 w-4" /> Retry camera
              </button>
              <button
                type="button"
                onClick={() => libraryInputRef.current?.click()}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-white px-4 text-sm font-black text-slate-950 transition hover:bg-slate-100"
              >
                <ImagePlus className="h-4 w-4" /> Upload image
              </button>
            </div>
          </div>
        )}
      </div>

      {active && (
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 bg-white p-3 sm:p-4">
          <button
            type="button"
            onClick={() => void startCamera(facingMode === "environment" ? "user" : "environment")}
            className="inline-flex h-12 items-center justify-center gap-2 justify-self-start rounded-2xl border border-slate-200 px-3 text-xs font-black text-slate-700 transition hover:border-cyan-300 hover:bg-cyan-50 sm:px-4 sm:text-sm"
          >
            <SwitchCamera className="h-5 w-5" />
            <span className="hidden sm:inline">Flip</span>
          </button>
          <button
            type="button"
            onClick={captureFrame}
            className="group relative flex h-18 w-18 items-center justify-center justify-self-center rounded-full bg-slate-950 p-1.5 shadow-[0_12px_30px_rgba(15,23,42,0.28)] transition hover:scale-105 focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-200"
            aria-label="Capture question frame"
          >
            <span className="flex h-full w-full items-center justify-center rounded-full bg-white transition group-active:scale-90">
              <span className="h-12 w-12 rounded-full bg-gradient-to-br from-cyan-400 to-violet-500" />
            </span>
          </button>
          <button
            type="button"
            onClick={() => cameraInputRef.current?.click()}
            className="inline-flex h-12 items-center justify-center gap-2 justify-self-end rounded-2xl border border-slate-200 px-3 text-xs font-black text-slate-700 transition hover:border-cyan-300 hover:bg-cyan-50 sm:px-4 sm:text-sm"
          >
            <ImagePlus className="h-5 w-5" />
            <span className="hidden sm:inline">Photo</span>
          </button>
        </div>
      )}
      <input ref={cameraInputRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(event) => void handleFile(event.target.files?.[0])} />
      <input ref={libraryInputRef} type="file" accept="image/*" className="hidden" onChange={(event) => void handleFile(event.target.files?.[0])} />
    </section>
  );
}
