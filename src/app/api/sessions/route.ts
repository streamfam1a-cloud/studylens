import { NextResponse } from "next/server";
import { count, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { studyQuestions, studySessions } from "@/db/schema";
import type { SessionDto } from "@/lib/study-types";

export const runtime = "nodejs";

export async function GET() {
  try {
    const rows = await db
      .select({
        id: studySessions.id,
        title: studySessions.title,
        subject: studySessions.subject,
        studyMode: studySessions.studyMode,
        honorConfirmed: studySessions.honorConfirmed,
        createdAt: studySessions.createdAt,
        updatedAt: studySessions.updatedAt,
        questionCount: count(studyQuestions.id),
      })
      .from(studySessions)
      .leftJoin(studyQuestions, eq(studySessions.id, studyQuestions.sessionId))
      .groupBy(studySessions.id)
      .orderBy(desc(studySessions.updatedAt))
      .limit(60);

    const sessions: SessionDto[] = rows.map((row) => ({
      ...row,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      questionCount: Number(row.questionCount),
    }));
    return NextResponse.json({ sessions });
  } catch (error) {
    console.error("Failed to list sessions", error);
    return NextResponse.json({ error: "Could not load study history." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  let body: { title?: unknown; subject?: unknown };
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const title = typeof body.title === "string" && body.title.trim() ? body.title.trim().slice(0, 72) : "New study session";
  const subject = typeof body.subject === "string" && body.subject.trim() ? body.subject.trim().slice(0, 80) : "General study";

  try {
    const created = await db
      .insert(studySessions)
      .values({ title, subject, studyMode: "practice", honorConfirmed: true })
      .returning();
    const session = created[0];
    if (!session) return NextResponse.json({ error: "Session was not created." }, { status: 500 });

    const dto: SessionDto = {
      id: session.id,
      title: session.title,
      subject: session.subject,
      studyMode: session.studyMode,
      honorConfirmed: session.honorConfirmed,
      createdAt: session.createdAt.toISOString(),
      updatedAt: session.updatedAt.toISOString(),
      questionCount: 0,
      questions: [],
    };
    return NextResponse.json({ session: dto }, { status: 201 });
  } catch (error) {
    console.error("Failed to create session", error);
    return NextResponse.json({ error: "Could not create study session." }, { status: 500 });
  }
}
