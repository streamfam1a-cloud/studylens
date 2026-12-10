"use client";

import { useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import {
  CheckCircle2,
  Copy,
  Download,
  MoreHorizontal,
  Plus,
  Share,
  Smartphone,
  X,
} from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function isIosDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function isSafariOnIos(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  return isIosDevice() && /safari/i.test(ua) && !/crios|fxios|edios|opios/i.test(ua);
}

export function InstallAppButton() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [open, setOpen] = useState(false);
  const [installed, setInstalled] = useState(false);
  const [ios] = useState(isIosDevice);
  const [safariIos] = useState(isSafariOnIos);
  const [origin, setOrigin] = useState("");
  const [copied, setCopied] = useState(false);
  const [qrCodeUrl, setQrCodeUrl] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
    const standalone =
      window.matchMedia?.("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    setInstalled(Boolean(standalone));

    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      const register = () => {
        navigator.serviceWorker.register("/sw.js").catch(() => {
          // PWA installation can still work from the manifest even if SW registration is blocked.
        });
      };
      if (document.readyState === "complete") register();
      else window.addEventListener("load", register, { once: true });
    }

    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
      setOpen(false);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  useEffect(() => {
    if (!open || !origin) {
      setQrCodeUrl("");
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(origin, {
      width: 360,
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#0f172a", light: "#ffffff" },
    })
      .then((url) => {
        if (!cancelled) setQrCodeUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrCodeUrl("");
      });
    return () => {
      cancelled = true;
    };
  }, [open, origin]);

  const beginInstall = useCallback(async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        await deferredPrompt.userChoice;
      } catch {
        setOpen(true);
      } finally {
        setDeferredPrompt(null);
      }
    } else {
      setOpen(true);
    }
  }, [deferredPrompt]);

  const copyAddress = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(origin);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }, [origin]);

  if (installed) {
    return (
      <span className="inline-flex min-h-11 items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-3 text-sm font-black text-emerald-800">
        <CheckCircle2 className="h-4.5 w-4.5" />
        <span className="hidden sm:inline">Installed</span>
      </span>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void beginInstall()}
        className="inline-flex min-h-11 items-center justify-center gap-2 rounded-2xl bg-slate-950 px-3 text-sm font-black text-white shadow-sm transition hover:-translate-y-0.5 hover:bg-slate-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-200 sm:px-4"
        aria-label="Install StudyLens on this device"
      >
        <Download className="h-4.5 w-4.5 text-cyan-300" />
        <span className="hidden min-[430px]:inline">Install app</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/55 backdrop-blur-sm sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label="Install StudyLens">
          <button type="button" className="absolute inset-0 cursor-default" aria-label="Close install instructions" onClick={() => setOpen(false)} />
          <section className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[2rem] bg-white p-5 shadow-2xl sm:rounded-[2rem] sm:p-7">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="absolute right-4 top-4 inline-flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 text-slate-700 transition hover:bg-slate-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-100"
              aria-label="Close"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="mb-5 flex items-center gap-4 pr-12">
              <span className="flex h-16 w-16 flex-none items-center justify-center rounded-[1.4rem] bg-gradient-to-br from-cyan-500 via-sky-600 to-violet-600 shadow-[0_16px_36px_rgba(8,145,178,0.30)]">
                <Smartphone className="h-8 w-8 text-white" />
              </span>
              <div>
                <p className="text-xs font-black uppercase tracking-[0.16em] text-cyan-700">Add to home screen</p>
                <h2 className="text-2xl font-black tracking-tight text-slate-950">Install StudyLens</h2>
              </div>
            </div>

            <div className="mb-5 rounded-2xl border border-slate-200 bg-slate-50 p-3">
              <p className="mb-1.5 text-xs font-black uppercase tracking-[0.12em] text-slate-500">Open this secure address on your phone</p>
              <div className="flex items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded-xl bg-white px-3 py-2.5 text-xs font-bold text-cyan-900 ring-1 ring-slate-200">{origin}</code>
                <button type="button" onClick={() => void copyAddress()} className="inline-flex h-10 flex-none items-center gap-1.5 rounded-xl bg-cyan-700 px-3 text-xs font-black text-white transition hover:bg-cyan-600 focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-100">
                  {copied ? <CheckCircle2 className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
            </div>

            <div className="mb-5 flex items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4">
              {qrCodeUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={qrCodeUrl} alt="QR code opening StudyLens on a phone" className="h-28 w-28 flex-none rounded-xl border border-slate-200 p-1 sm:h-32 sm:w-32" />
              ) : (
                <div className="h-28 w-28 flex-none animate-pulse rounded-xl bg-slate-100 sm:h-32 sm:w-32" />
              )}
              <div className="min-w-0">
                <h3 className="text-base font-black text-slate-950">Scan with your phone camera</h3>
                <p className="mt-1 text-sm leading-6 text-slate-600">
                  Open the phone’s Camera app, point at this code, then tap the HTTPS link. After StudyLens opens, use the install button or browser menu.
                </p>
                {origin.startsWith("http://") && (
                  <p className="mt-2 rounded-xl bg-amber-50 px-2.5 py-2 text-xs font-black leading-5 text-amber-800">
                    Phone installation and camera access need an HTTPS address. Use the platform’s secure Preview or deploy URL.
                  </p>
                )}
              </div>
            </div>

            <div className="mb-5 rounded-2xl bg-slate-950 p-4 text-white">
              <div className="flex items-start gap-3">
                <span className="flex h-11 w-11 flex-none items-center justify-center rounded-2xl bg-cyan-400 text-slate-950">
                  <Download className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="text-base font-black">Android APK installer</h3>
                  <p className="mt-1 text-sm leading-6 text-slate-300">
                    Download the signed StudyLens APK for Android 8.0 or newer. The native shell opens the hosted PWA and includes camera/upload support.
                  </p>
                  <a
                    href="/api/download/apk"
                    className="mt-3 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-cyan-400 px-4 text-sm font-black text-slate-950 transition hover:-translate-y-0.5 hover:bg-cyan-300 focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-200"
                  >
                    <Download className="h-5 w-5" /> Download StudyLens-1.0.0.apk
                  </a>
                  <a
                    href="/install"
                    className="mt-2 inline-flex min-h-11 w-full items-center justify-center rounded-2xl border border-white/15 bg-white/10 px-4 text-sm font-black text-white transition hover:bg-white/15 focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-200"
                  >
                    Open step-by-step install guide
                  </a>
                  <p className="mt-2 text-[11px] font-semibold leading-5 text-slate-400">
                    Version 1.0.0 · signed APK · 78 KB. Do not extract the APK—open it directly. After download, allow installation from your browser or Files app. If the built-in preview address is protected, use the APK’s connection screen to paste a public HTTPS deployment URL.
                  </p>
                </div>
              </div>
            </div>

            {deferredPrompt && (
              <button type="button" onClick={() => void beginInstall()} className="mb-5 inline-flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-cyan-600 to-violet-600 px-5 py-3.5 text-sm font-black text-white shadow-lg transition hover:-translate-y-0.5 focus:outline-none focus-visible:ring-4 focus-visible:ring-cyan-200">
                <Download className="h-5 w-5" /> Install PWA from browser
              </button>
            )}

            {ios ? (
              <div className="space-y-3">
                <h3 className="text-lg font-black text-slate-950">iPhone or iPad</h3>
                {!safariIos && (
                  <p className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-sm font-bold leading-6 text-amber-950">
                    iOS home-screen installation works from Safari. Copy the address, open Safari, paste it, then follow these steps.
                  </p>
                )}
                <ol className="space-y-2.5">
                  {[
                    { icon: Share, text: "Tap the Safari Share button at the bottom or top of the screen." },
                    { icon: Plus, text: "Choose “Add to Home Screen” from the share sheet." },
                    { icon: CheckCircle2, text: "Tap “Add”. StudyLens will appear with its own icon and open full-screen." },
                  ].map((step, index) => (
                    <li key={step.text} className="flex items-start gap-3 rounded-2xl bg-slate-50 p-3.5">
                      <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-cyan-100 text-cyan-800">
                        <step.icon className="h-4.5 w-4.5" />
                      </span>
                      <span className="pt-1 text-sm font-bold leading-6 text-slate-700"><span className="mr-1.5 text-slate-400">{index + 1}.</span>{step.text}</span>
                    </li>
                  ))}
                </ol>
              </div>
            ) : (
              <div className="space-y-3">
                <h3 className="text-lg font-black text-slate-950">Android, Chromebook, or desktop Chrome/Edge</h3>
                <ol className="space-y-2.5">
                  {[
                    { icon: Download, text: deferredPrompt ? "Tap “Install on this device now” and confirm the browser dialog." : "Open the browser menu and choose “Install app” or “Add to Home screen”." },
                    { icon: MoreHorizontal, text: "If no install bar appears, tap the ⋮ / ⋯ menu in Chrome, Edge, or Samsung Internet." },
                    { icon: CheckCircle2, text: "Confirm. The StudyLens icon will be added to the home screen or app launcher." },
                  ].map((step, index) => (
                    <li key={step.text} className="flex items-start gap-3 rounded-2xl bg-slate-50 p-3.5">
                      <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-cyan-100 text-cyan-800">
                        <step.icon className="h-4.5 w-4.5" />
                      </span>
                      <span className="pt-1 text-sm font-bold leading-6 text-slate-700"><span className="mr-1.5 text-slate-400">{index + 1}.</span>{step.text}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            <p className="mt-5 rounded-2xl bg-slate-950 p-4 text-xs font-semibold leading-6 text-slate-300">
              Camera access requires HTTPS and permission after opening the installed app. The preview address is already secure. If your phone cannot reach this sandbox preview, deploy the project to a public HTTPS host first.
            </p>
          </section>
        </div>
      )}
    </>
  );
}
