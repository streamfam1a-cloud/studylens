import { NextResponse } from "next/server";
import { callStudyAi, isAiConfigured } from "@/lib/ai";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  let body: { imageData?: unknown };
  try {
    body = (await request.json()) as { imageData?: unknown };
  } catch {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }

  const imageData =
    typeof body.imageData === "string" && body.imageData.startsWith("data:image/")
      ? body.imageData.slice(0, 4_500_000)
      : null;
  if (!imageData) return NextResponse.json({ error: "no_image" }, { status: 400 });

  if (!isAiConfigured()) {
    return NextResponse.json({ error: "no_key" }, { status: 503 });
  }

  try {
    const solution = await callStudyAi({ prompt: "", imageData, questionType: "auto", choices: [] });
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
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "AI request failed";
    return NextResponse.json({ error: "ai_failed", message: message.slice(0, 200) }, { status: 502 });
  }
}
