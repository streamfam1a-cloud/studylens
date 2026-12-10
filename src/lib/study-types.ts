export const QUESTION_TYPES = [
  { id: "auto", label: "Auto detect", hint: "Let the study engine classify the prompt" },
  { id: "multiple-choice", label: "Multiple choice", hint: "Options A–F or an answer list" },
  { id: "short-answer", label: "Short answer", hint: "Definitions, facts, and concise responses" },
  { id: "worked", label: "Worked problem", hint: "Math, formulas, calculations, and steps" },
  { id: "drawing", label: "Connect / plot", hint: "Coordinates, graphing, and point ordering" },
] as const;

export type QuestionTypeId = (typeof QUESTION_TYPES)[number]["id"];
export type ResolvedQuestionType = Exclude<QuestionTypeId, "auto">;

export interface DiagramPoint {
  x: number;
  y: number;
  label?: string;
}

export interface StudySource {
  title: string;
  url: string;
  publisher?: string;
}

export interface StudySolution {
  answer: string;
  explanation: string;
  steps: string[];
  detectedType: ResolvedQuestionType;
  choices: string[];
  diagramPoints?: DiagramPoint[];
  confidence: number;
  engine: string;
  warnings: string[];
  sources?: StudySource[];
}

export interface AnalyzeRequestBody {
  prompt: string;
  questionType?: QuestionTypeId;
  choices?: string[];
  imageData?: string | null;
  sessionId?: string | null;
  subject?: string;
  honorConfirmed?: boolean;
  apiKey?: string;
  model?: string;
}

export interface SavedQuestionDto {
  id: string;
  sessionId: string;
  prompt: string;
  questionType: string;
  detectedType: string;
  choices: string[];
  imageData: string | null;
  answer: string;
  explanation: string;
  steps: string[];
  diagramPoints: DiagramPoint[] | null;
  engine: string;
  confidence: number;
  sources: StudySource[] | null;
  createdAt: string;
}

export interface SessionDto {
  id: string;
  title: string;
  subject: string;
  studyMode: string;
  honorConfirmed: boolean;
  createdAt: string;
  updatedAt: string;
  questions?: SavedQuestionDto[];
  questionCount?: number;
}
