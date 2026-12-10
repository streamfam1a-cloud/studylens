import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { studyQuestions, studySessions } from "@/db/schema";
import { toQuestionDto } from "@/lib/serialize";
import type { SessionDto } from "@/lib/study-types";

export const runtime = "nodejs";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  try {
    const sessions = await db.select().from(studySessions).where(eq(studySessions.id, id)).limit(1);
    const session = sessions[0];
    if (!session) return NextResponse.json({ error: "Session not found." }, { status: 404 });

    const questions = await db
      .select()
      .from(studyQuestions)
      .where(eq(studyQuestions.sessionId, id))
      .orderBy(asc(studyQuestions.createdAt));

    const dto: SessionDto = {
      id: session.id,
      title: session.title,
      subject: session.subject,
      studyMode: session.studyMode,
      honorConfirmed: session.honorConfirmed,
      createdAt: session.createdAt.toISOString(),
      updatedAt: session.updatedAt.toISOString(),
      questionCount: questions.length,
      questions: questions.map(toQuestionDto),
    };
    return NextResponse.json({ session: dto });
  } catch (error) {
    console.error("Failed to load session", error);
    return NextResponse.json({ error: "Could not load this session." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const { id } = await context.params;
  try {
    const deleted = await db.delete(studySessions).where(eq(studySessions.id, id)).returning({ id: studySessions.id });
    if (!deleted[0]) return NextResponse.json({ error: "Session not found." }, { status: 404 });
    return NextResponse.json({ ok: true, id });
  } catch (error) {
    console.error("Failed to delete session", error);
    return NextResponse.json({ error: "Could not delete session." }, { status: 500 });
  }
}
