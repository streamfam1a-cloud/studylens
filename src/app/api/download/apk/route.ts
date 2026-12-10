import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

const APK_FILE = "StudyLens-1.0.0.apk";

export async function GET() {
  const apkPath = path.join(process.cwd(), "public", "downloads", APK_FILE);

  try {
    const apk = await readFile(apkPath);
    return new NextResponse(new Uint8Array(apk), {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.android.package-archive",
        "Content-Length": String(apk.byteLength),
        "Content-Disposition": `attachment; filename="StudyLens-1.0.0.apk"; filename*=UTF-8''StudyLens-1.0.0.apk`,
        "Cache-Control": "public, max-age=300",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("APK download failed", error);
    return NextResponse.json(
      {
        error: "The APK installer is missing from the server build.",
        expectedPath: `/downloads/${APK_FILE}`,
      },
      { status: 404 },
    );
  }
}
