import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { studyQuestions, studySessions } from "@/db/schema";
import { callStudyAi, isAiConfigured } from "@/lib/ai";
import { lookupKnowledge } from "@/lib/knowledge";
import { solveLocally } from "@/lib/solver";
import { toQuestionDto } from "@/lib/serialize";
import type { AnalyzeRequestBody, StudySolution } from "@/lib/study-types";

export const runtime = "nodejs";
export const maxDuration = 60;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: Request) {
  let body: AnalyzeRequestBody;
  try {
    body = (await request.json()) as AnalyzeRequestBody;
  } catch {
    return NextResponse.json({ error: "Invalid JSON request." }, { status: 400 });
  }

  const prompt = typeof body.prompt === "string" ? body.prompt.trim().slice(0, 16_000) : "";
  const imageData = typeof body.imageData === "string" && body.imageData.startsWith("data:image/")
    ? body.imageData.slice(0, 4_500_000)
    : null;
  const choices = Array.isArray(body.choices)
    ? body.choices.filter((choice): choice is string => typeof choice === "string").map((choice) => choice.slice(0, 500)).slice(0, 8)
    : [];

  if (!prompt && !imageData) {
    return NextResponse.json({ error: "Add question text or capture an image before analysis." }, { status: 400 });
  }
  if (body.honorConfirmed !== true) {
    return NextResponse.json(
      { error: "Please confirm that this scan is for practice, homework review, or permitted study use." },
      { status: 403 },
    );
  }

  const localSolution = solveLocally({ prompt: prompt || "Image question requiring visual interpretation.", questionType: body.questionType, choices });
  const aiEnabled = isAiConfigured(body.apiKey);
  let solution: StudySolution = localSolution;
  let aiError: string | null = null;

  if (aiEnabled) {
    try {
      solution = await callStudyAi({
        prompt,
        questionType: body.questionType,
        choices,
        imageData,
        apiKey: body.apiKey,
        model: body.model,
      });
      if (!solution.choices.length && localSolution.choices.length) solution.choices = localSolution.choices;
      if (!solution.diagramPoints?.length && localSolution.diagramPoints?.length) {
        solution.diagramPoints = localSolution.diagramPoints;
      }
    } catch (error) {
      aiError = error instanceof Error ? error.message : "The AI service could not complete the request.";
      solution = localSolution;
      solution.warnings = [`AI request failed; local fallback was used. ${aiError}`, ...solution.warnings];
    }
  }

  if (!aiEnabled || aiError) {
    const needsKnowledge = solution.detectedType === "short-answer" && solution.confidence < 75 && prompt.length > 8;
    if (needsKnowledge) {
      const knowledge = await lookupKnowledge(prompt);
      if (knowledge) {
        solution = {
          ...solution,
          answer: knowledge.answer,
          explanation: knowledge.explanation,
          confidence: knowledge.confidence,
          engine: "knowledge-lookup + local-study-engine",
          sources: [knowledge.source, ...(solution.sources ?? [])],
        };
      }
    }
  }

  if (imageData && !prompt && solution.confidence < 40) {
    return NextResponse.json(
      { error: "The image needs OCR text or a vision-capable AI connection. Use Extract text, or add an API key in Settings." },
      { status: 422 },
    );
  }

  try {
    let sessionId = typeof body.sessionId === "string" && UUID_PATTERN.test(body.sessionId) ? body.sessionId : null;

    if (sessionId) {
      const existing = await db.select({ id: studySessions.id }).from(studySessions).where(eq(studySessions.id, sessionId)).limit(1);
      if (!existing[0]) sessionId = null;
    }

    if (!sessionId) {
      const titleSource = prompt || "Camera question";
      const created = await db
        .insert(studySessions)
        .values({
          title: titleSource.replace(/\s+/g, " ").slice(0, 72),
          subject: typeof body.subject === "string" && body.subject.trim() ? body.subject.trim().slice(0, 80) : "General study",
          studyMode: "practice",
          honorConfirmed: true,
        })
        .returning({ id: studySessions.id });
      sessionId = created[0]?.id ?? null;
    } else {
      await db.update(studySessions).set({ updatedAt: new Date() }).where(eq(studySessions.id, sessionId));
    }

    if (!sessionId) throw new Error("The study session could not be created.");

    const inserted = await db
      .insert(studyQuestions)
      .values({
        sessionId,
        prompt: prompt || "(Image-only question)",
        questionType: body.questionType ?? "auto",
        detectedType: solution.detectedType,
        choices: solution.choices,
        imageData,
        answer: solution.answer.slice(0, 12_000),
        explanation: solution.explanation.slice(0, 12_000),
        steps: solution.steps.slice(0, 30),
        diagramPoints: solution.diagramPoints ?? null,
        sources: solution.sources ?? null,
        engine: solution.engine.slice(0, 120),
        confidence: solution.confidence,
      })
      .returning();

    const question = inserted[0];
    if (!question) throw new Error("The answer could not be saved.");

    return NextResponse.json({
      solution,
      question: toQuestionDto(question),
      sessionId,
      aiConfigured: aiEnabled,
      aiError,
    });
  } catch (databaseError) {
    console.error("Failed to persist study analysis", databaseError);
    return NextResponse.json(
      {
        solution,
        aiConfigured: aiEnabled,
        aiError,
        warning: "The answer was generated but could not be saved to history.",
      },
      { status: 207 },
    );
  }
}
