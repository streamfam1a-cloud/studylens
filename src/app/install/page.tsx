import type { Metadata } from "next";
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Download,
  FileArchive,
  FolderDown,
  ShieldCheck,
  Smartphone,
} from "lucide-react";

export const metadata: Metadata = {
  title: "Install StudyLens APK for Android",
  description: "Download and install the StudyLens Android APK. Do not unzip the APK; tap it to install.",
};

const STEPS = [
  {
    title: "Download the APK",
    body: "Tap the blue download button. The file is named StudyLens-1.0.0.apk and is about 79 KB.",
  },
  {
    title: "Do not extract/unzip it",
    body: "An APK is already the Android installer. If your phone offers “Extract”, cancel and open the file directly from Downloads or Files.",
  },
  {
    title: "Allow this source if asked",
    body: "Android may ask permission to install unknown apps. Allow the browser, Files, or Downloads app, then return and tap Install.",
  },
  {
    title: "Open StudyLens and allow camera",
    body: "After installation, the StudyLens icon appears in the app drawer. Open it and allow camera access when scanning a question.",
  },
];

export default function InstallPage() {
  return (
    <main className="min-h-screen bg-[#f4f7fb] px-4 py-6 text-slate-950 sm:px-6 sm:py-10">
      <div className="mx-auto w-full max-w-2xl">
        <a
          href="/"
          className="mb-5 inline-flex min-h-11 items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 text-sm font-black text-slate-800 shadow-sm transition hover:-translate-y-0.5 hover:border-cyan-300 hover:text-cyan-800"
        >
          <ArrowLeft className="h-4 w-4" /> Back to StudyLens
        </a>

        <section className="overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-[0_24px_70px_rgba(15,23,42,0.14)]">
          <div className="bg-gradient-to-br from-cyan-600 via-sky-700 to-violet-700 p-6 text-white sm:p-9">
            <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-[1.4rem] bg-white/15 ring-1 ring-white/25">
              <Smartphone className="h-8 w-8" />
            </div>
            <p className="text-xs font-black uppercase tracking-[0.18em] text-cyan-100">Android installer</p>
            <h1 className="mt-2 text-4xl font-black leading-[0.98] tracking-[-0.05em] sm:text-5xl">
              Install StudyLens APK
            </h1>
            <p className="mt-4 max-w-xl text-sm leading-7 text-cyan-50 sm:text-base">
              You do not need to extract the downloaded file. The APK itself is the app installer—download it, open it, and tap Install.
            </p>

            <a
              href="/api/download/apk"
              className="mt-7 inline-flex min-h-15 w-full items-center justify-center gap-3 rounded-2xl bg-cyan-300 px-6 py-4 text-base font-black text-slate-950 shadow-[0_18px_45px_rgba(8,145,178,0.35)] transition hover:-translate-y-0.5 hover:bg-cyan-200 focus:outline-none focus-visible:ring-4 focus-visible:ring-white/40 sm:w-auto"
            >
              <Download className="h-6 w-6" />
              Download StudyLens-1.0.0.apk
            </a>

            <div className="mt-4 flex flex-wrap gap-2 text-xs font-bold text-cyan-50">
              <span className="rounded-full bg-white/12 px-3 py-1.5 ring-1 ring-white/15">Android 8.0+</span>
              <span className="rounded-full bg-white/12 px-3 py-1.5 ring-1 ring-white/15">Version 1.0.0</span>
              <span className="rounded-full bg-white/12 px-3 py-1.5 ring-1 ring-white/15">Signed APK v2</span>
              <span className="rounded-full bg-white/12 px-3 py-1.5 ring-1 ring-white/15">79 KB</span>
            </div>
          </div>

          <div className="space-y-5 p-5 sm:p-8">
            <section className="flex gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
              <AlertTriangle className="mt-0.5 h-6 w-6 flex-none text-amber-700" />
              <div className="text-sm leading-6 text-amber-950">
                <p className="font-black">If you “extracted” the APK, stop here.</p>
                <p className="mt-1">
                  An APK is a packaged installer and also looks like a ZIP archive. Seeing extracted files does not mean the app is inside a subfolder. Go back to Downloads/Files and tap the original <span className="font-mono font-black">StudyLens-1.0.0.apk</span> file.
                </p>
              </div>
            </section>

            <ol className="grid gap-3">
              {STEPS.map((step, index) => (
                <li key={step.title} className="flex gap-4 rounded-2xl bg-slate-50 p-4 sm:p-5">
                  <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-cyan-700 text-sm font-black text-white">
                    {index + 1}
                  </span>
                  <div>
                    <h2 className="text-base font-black text-slate-950">{step.title}</h2>
                    <p className="mt-1 text-sm leading-6 text-slate-600">{step.body}</p>
                  </div>
                </li>
              ))}
            </ol>

            <section className="rounded-2xl border border-slate-200 p-4 sm:p-5">
              <h2 className="flex items-center gap-2 text-base font-black text-slate-950">
                <FileArchive className="h-5 w-5 text-cyan-700" />
                If the file became .apk.zip
              </h2>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Some phones or browsers add an extra <span className="font-mono">.zip</span> suffix. Rename the downloaded file so its full name ends with <span className="font-mono font-black">.apk</span>, for example <span className="font-mono">StudyLens-1.0.0.apk</span>, then open it.
              </p>
            </section>

            <section className="grid gap-3 sm:grid-cols-2">
              <a
                href="/downloads/StudyLens-1.0.0.apk"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 text-sm font-black text-slate-800 transition hover:-translate-y-0.5 hover:border-cyan-300 hover:bg-cyan-50"
              >
                <FolderDown className="h-4 w-4" />
                Alternate static APK link
              </a>
              <a
                href="/StudyLens-Android-Installer.apk"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 text-sm font-black text-slate-800 transition hover:-translate-y-0.5 hover:border-cyan-300 hover:bg-cyan-50"
              >
                <Download className="h-4 w-4" />
                Root-named APK copy
              </a>
            </section>

            <section className="rounded-2xl bg-slate-950 p-5 text-white">
              <h2 className="flex items-center gap-2 text-base font-black">
                <ShieldCheck className="h-5 w-5 text-cyan-300" />
                Installation checks
              </h2>
              <ul className="mt-3 grid gap-2 text-sm leading-6 text-slate-200">
                <li className="flex gap-2"><CheckCircle2 className="mt-1 h-4 w-4 flex-none text-emerald-400" /> APK Signature Scheme v2 verified.</li>
                <li className="flex gap-2"><CheckCircle2 className="mt-1 h-4 w-4 flex-none text-emerald-400" /> Package name: <span className="font-mono">app.studylens.mobile</span>.</li>
                <li className="flex gap-2"><Camera className="mt-1 h-4 w-4 flex-none text-cyan-300" /> Camera and file-upload permissions are included for scanning.</li>
              </ul>
              <p className="mt-4 text-xs leading-5 text-slate-400">
                SHA-256: <span className="break-all font-mono">8d3794fe70434138679f5d1b6a041856bccc8d9e84db163e1e74dae06cbcbf14</span>
              </p>
            </section>

            <p className="text-center text-xs leading-5 text-slate-500">
              iPhone/iPad cannot install APK files. On iOS, open <a className="font-black text-cyan-800 underline" href="/">StudyLens</a> in Safari, tap Share, and choose Add to Home Screen.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
