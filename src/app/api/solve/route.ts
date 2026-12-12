import { NextResponse } from "next/server";
import { callStudyAi, isAiConfigured } from "@/lib/ai";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  let body: { imageData?: unknown; crops?: unknown };
  try {
    body = (await request.json()) as { imageData?: unknown; crops?: unknown };
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const imageData =
    typeof body.imageData === "string" && body.imageData.startsWith("data:image/")
      ? body.imageData.slice(0, 4_500_000)
      : null;
  const crops = Array.isArray(body.crops)
    ? body.crops.filter((c): c is string => typeof c === "string" && c.startsWith("data:image/")).slice(0, 2).map((c) => c.slice(0, 3_000_000))
    : [];
  if (!imageData) return NextResponse.json({ error: "no_image" }, { status: 400 });

  if (!isAiConfigured()) {
    return NextResponse.json({ error: "no_key" }, { status: 503 });
  }

  try {
    const solution = await callStudyAi({ prompt: "", imageData, extraImages: crops, questionType: "auto", choices: [] });
    const answer = solution.answer.trim();
    const found = answer.length > 0 && !answer.startsWith("The model did not return");
    return NextResponse.json({
      found,
      answer: found ? answer : "",
      steps: found ? solution.steps.slice(0, 40) : [],
      formulas: found ? solution.formulas : [],
      tables: found ? solution.tables : [],
      diagram: found ? solution.diagram : null,
      engine: solution.engine,
      confidence: solution.confidence,
      seen: solution.seen,
      label: solution.label,
      cutOff: solution.cutOff,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "AI request failed";
    return NextResponse.json({ error: "ai_failed", message: message.slice(0, 200) }, { status: 502 });
  }
}
