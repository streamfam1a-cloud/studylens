import type {
  DiagramPoint,
  QuestionTypeId,
  ResolvedQuestionType,
  StudySolution,
  StudySource,
} from "./study-types";

interface CallAiOptions {
  prompt: string;
  questionType?: QuestionTypeId;
  choices?: string[];
  imageData?: string | null;
  apiKey?: string;
  model?: string;
}

interface AiJsonShape {
  answer?: unknown;
  explanation?: unknown;
  steps?: unknown;
  detectedType?: unknown;
  choices?: unknown;
  diagramPoints?: unknown;
  confidence?: unknown;
  warnings?: unknown;
  sources?: unknown;
  seen?: unknown;
  label?: unknown;
}

const VALID_TYPES: ResolvedQuestionType[] = ["multiple-choice", "short-answer", "worked", "drawing"];

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : typeof value === "number" ? String(value) : fallback;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => asString(item)).filter(Boolean);
}

function normalizePoints(value: unknown): DiagramPoint[] {
  if (!Array.isArray(value)) return [];
  const points: DiagramPoint[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const x = Number(record.x);
    const y = Number(record.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const label = asString(record.label);
    points.push(label ? { x, y, label } : { x, y });
  }
  return points;
}

function normalizeSources(value: unknown): StudySource[] {
  if (!Array.isArray(value)) return [];
  const sources: StudySource[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const title = asString(record.title);
    const url = asString(record.url);
    if (!title || !url) continue;
    const publisher = asString(record.publisher);
    sources.push(publisher ? { title, url, publisher } : { title, url });
  }
  return sources;
}

function extractJson(content: string): AiJsonShape {
  const fenced = content.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const raw = fenced?.[1] ?? content;
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) throw new Error("AI returned no JSON object");
  return JSON.parse(raw.slice(start, end + 1)) as AiJsonShape;
}

export function isAiConfigured(userKey?: string): boolean {
  return Boolean(userKey?.trim() || process.env.OPENAI_API_KEY?.trim());
}

export async function callStudyAi(options: CallAiOptions): Promise<StudySolution & { seen: string; label: string }> {
  const apiKey = options.apiKey?.trim() || process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) throw new Error("No AI API key is configured.");

  const baseUrl = (process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1").replace(/\/$/, "");
  const models = options.model?.trim() ? [options.model.trim()] : process.env.OPENAI_MODEL?.trim() ? [process.env.OPENAI_MODEL.trim()] : ["o4-mini", "gpt-4o"];
  let model = models[0];
  const hasImage = Boolean(options.imageData?.startsWith("data:image/"));

  const systemPrompt = [
    "You are StudyLens, a rigorous study coach for permitted practice, homework review, and exam preparation.",
    "Analyze the captured question and provide a correct, concise answer plus teachable solution steps.",
    "For multiple choice, name the matching option letter and text. For worked problems, show clear steps and final answer.",
    "For short answers, give a direct answer and a brief explanation. For connect/plot questions, infer or list ordered coordinates when visible.",
    "If an image is unclear, say what is missing instead of inventing details.",
    "The image is a live camera frame, often a phone photographing a screen or paper: expect glare, tilt, blur, moire, clutter and other UI around it. Find the main question anywhere in the frame, even if small or partly cut off, and ALWAYS answer it as best you can.",
    "Only if there is truly no question or problem text anywhere, set answer to an empty string.",
    "Always include a field seen: a short transcription (max 20 words) of the question text you could read, or what you saw instead.",
    "NEVER leave answer empty if any question text is visible. Answer exactly ONE MAIN question at a time (e.g. Question 2): the main question whose text sits closest to the centre of the image. Answer ALL of its sub-parts, (a), (b), (c) and so on, together in the same reply, one sub-part per line starting with its letter. If the main question has no sub-parts, give the single answer. Never answer a different main question in the same reply. Use the shared stem, table or case study that the question needs.",
    "Set label to which main question you answered, such as Question 2 or Q2. If the heading is not visible, use the question number if you can see it, else the first 4 words.",
    "Questions are university level and can be of ANY type: multiple choice, true/false, fill-in-the-blank, calculation, accounting, finance, statistics, engineering, physics, chemistry, programming, proofs, case studies, essay, discuss/explain/evaluate, short answer. Answer each type correctly and in the form it expects, like a top student would.",
    "Calculations: give the final numerical answers with units plus the key formula and numbers used, compactly (e.g. CV = EV - AC = -100M; CPI = 0.8). Multiple choice / true-false: letter or value plus the option text. Essay, discuss, explain, evaluate questions: a direct structured answer of the key points, about 80 to 150 words, as bullet lines starting with a dash. Programming: the code or result. Do not restate the question.",
    "Accuracy matters more than speed: work every calculation through carefully (for project networks do a full forward and backward pass; for finance/accounting recompute totals) and double-check before giving the final answer.",
    "Return only JSON matching this TypeScript type:",
    '{ answer: string; explanation: string; steps: string[]; detectedType: "multiple-choice"|"short-answer"|"worked"|"drawing"; choices: string[]; diagramPoints: {x:number;y:number;label?:string}[]; seen:string; label:string; confidence:number; warnings:string[]; sources:{title:string;url:string;publisher?:string}[] }',
  ].join("\n");

  const choiceText = options.choices?.length ? `\nProvided choices:\n${options.choices.map((choice) => `- ${choice}`).join("\n")}` : "";
  const typeText = options.questionType && options.questionType !== "auto" ? `\nRequested question type: ${options.questionType}` : "";
  const userText = `Question/OCR text:\n${options.prompt || "(no text provided; inspect the image)"}${typeText}${choiceText}`;

  const userContent = hasImage
    ? [
        { type: "text", text: userText },
        { type: "image_url", image_url: { url: options.imageData, detail: "high" } },
      ]
    : userText;

  let response: Response | null = null;
  let lastError = "AI request failed";
  for (const m of models) {
    model = m;
    const reasoning = /^o\d/.test(m);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), reasoning ? 38_000 : 18_000);
    try {
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        signal: controller.signal,
        headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model: m,
          ...(reasoning ? { max_completion_tokens: 12000, reasoning_effort: "medium" } : { temperature: 0.1, max_tokens: 1500 }),
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userContent },
          ],
        }),
      });
      if (res.ok) {
        response = res;
        break;
      }
      const errorText = await res.text().catch(() => "");
      lastError = `AI service returned ${res.status}`;
      try {
        const errorJson = JSON.parse(errorText) as { error?: { message?: string } };
        if (errorJson.error?.message) lastError = errorJson.error.message;
      } catch {
        if (errorText) lastError += `: ${errorText.slice(0, 180)}`;
      }
    } catch (e) {
      lastError = e instanceof Error && e.name === "AbortError" ? "AI took too long" : e instanceof Error ? e.message : lastError;
    } finally {
      clearTimeout(timer);
    }
  }
  if (!response) throw new Error(lastError);

  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error("AI service returned an empty response");

  const json = extractJson(content);
  const detectedType = VALID_TYPES.includes(json.detectedType as ResolvedQuestionType)
    ? (json.detectedType as ResolvedQuestionType)
    : "short-answer";
  const confidenceValue = Number(json.confidence);
  const scaled = confidenceValue > 0 && confidenceValue <= 1 ? confidenceValue * 100 : confidenceValue;
  const confidence = Number.isFinite(scaled) ? Math.max(1, Math.min(99, Math.round(scaled))) : 82;

  return {
    answer: asString(json.answer, "The model did not return a final answer."),
    explanation: asString(json.explanation, "The model returned no explanation."),
    steps: asStringArray(json.steps),
    detectedType,
    choices: asStringArray(json.choices),
    diagramPoints: normalizePoints(json.diagramPoints),
    warnings: asStringArray(json.warnings),
    sources: normalizeSources(json.sources),
    confidence,
    seen: asString(json.seen).slice(0, 160),
    label: asString(json.label).slice(0, 40),
    engine: `ai:${model}`,
  };
}
