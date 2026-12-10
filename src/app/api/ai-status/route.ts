import { NextResponse } from "next/server";
import { isAiConfigured } from "@/lib/ai";

export const runtime = "nodejs";

export async function GET() {
  return NextResponse.json({
    serverAiConfigured: isAiConfigured(),
    optionalBrowserKey: true,
    knowledgeLookup: true,
    clientOcr: true,
    supportedQuestionTypes: ["multiple-choice", "short-answer", "worked", "drawing"],
  });
}
