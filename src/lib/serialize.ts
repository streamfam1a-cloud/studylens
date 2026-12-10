import type { StudyQuestion } from "@/db/schema";
import type { SavedQuestionDto } from "@/lib/study-types";

export function toQuestionDto(row: StudyQuestion): SavedQuestionDto {
  return {
    id: row.id,
    sessionId: row.sessionId,
    prompt: row.prompt,
    questionType: row.questionType,
    detectedType: row.detectedType,
    choices: row.choices ?? [],
    imageData: row.imageData,
    answer: row.answer,
    explanation: row.explanation,
    steps: row.steps ?? [],
    diagramPoints: row.diagramPoints ?? null,
    sources: row.sources ?? null,
    engine: row.engine,
    confidence: row.confidence,
    createdAt: row.createdAt.toISOString(),
  };
}
