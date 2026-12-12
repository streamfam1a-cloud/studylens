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
  extraImages?: string[];
  apiKey?: string;
  model?: string;
}

export interface Table { title: string; headers: string[]; rows: string[][] }
export interface Diagram {
  title: string;
  nodes: { id: string; label: string; x: number; y: number }[];
  edges: { from: string; to: string; label?: string }[];
  highlight: string[];
}

function normalizeTables(value: unknown): Table[] {
  if (!Array.isArray(value)) return [];
  const out: Table[] = [];
  for (const t of value.slice(0, 6)) {
    if (!t || typeof t !== "object") continue;
    const r = t as Record<string, unknown>;
    const headers = asStringArray(r.headers).slice(0, 12);
    const rows = Array.isArray(r.rows) ? r.rows.slice(0, 40).map((row) => (Array.isArray(row) ? row.map((c) => asString(c)).slice(0, 12) : [])) : [];
    if (headers.length || rows.length) out.push({ title: asString(r.title), headers, rows });
  }
  return out;
}

function normalizeDiagram(value: unknown): Diagram | null {
  if (!value || typeof value !== "object") return null;
  const r = value as Record<string, unknown>;
  const nodes: Diagram["nodes"] = [];
  if (Array.isArray(r.nodes)) {
    for (const n of r.nodes.slice(0, 40)) {
      if (!n || typeof n !== "object") continue;
      const o = n as Record<string, unknown>;
      const id = asString(o.id);
      const x = Number(o.x);
      const y = Number(o.y);
      if (!id || !Number.isFinite(x) || !Number.isFinite(y)) continue;
      nodes.push({ id, label: asString(o.label, id).slice(0, 40), x: Math.max(0, Math.min(100, x)), y: Math.max(0, Math.min(60, y)) });
    }
  }
  if (nodes.length < 2) return null;
  const ids = new Set(nodes.map((n) => n.id));
  const edges: Diagram["edges"] = [];
  if (Array.isArray(r.edges)) {
    for (const e of r.edges.slice(0, 80)) {
      if (!e || typeof e !== "object") continue;
      const o = e as Record<string, unknown>;
      const from = asString(o.from);
      const to = asString(o.to);
      if (ids.has(from) && ids.has(to)) edges.push({ from, to, label: asString(o.label).slice(0, 20) || undefined });
    }
  }
  return { title: asString(r.title).slice(0, 80), nodes, edges, highlight: asStringArray(r.highlight).filter((h) => ids.has(h)) };
}

interface AiJsonShape {
  formulas?: unknown;
  tables?: unknown;
  diagram?: unknown;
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
  cutOff?: unknown;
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

async function locatePointer(apiKey: string, baseUrl: string, imageData: string): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9_000);
  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      signal: controller.signal,
      headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({
        model: "gpt-4.1",
        temperature: 0,
        max_tokens: 250,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              'You look at a photo of an exam screen. Find any mouse cursor/arrow, hand or finger, pen, red circle, underline, highlight or other mark that points at or surrounds ONE particular question. Return only JSON: {"found": boolean, "label": string, "text": string, "where": string}. label = the main question number or heading that the pointer/circle is on or next to (e.g. "Question 3"), text = the first 15 words of that question, where = short description of where the pointer is. If you cannot see any pointer or mark, found=false. Do not guess.',
          },
          { role: "user", content: [{ type: "text", text: "Where is the pointer or circle?" }, { type: "image_url", image_url: { url: imageData, detail: "high" } }] },
        ],
      }),
    });
    if (!res.ok) return "";
    const j = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const o = JSON.parse(j.choices?.[0]?.message?.content ?? "{}") as { found?: boolean; label?: string; text?: string; where?: string };
    if (!o.found) return "";
    return `POINTER FOUND by a first pass: ${o.where ?? "a pointer/circle"} is on ${o.label ?? "a question"}: "${(o.text ?? "").slice(0, 120)}". You MUST answer THAT main question (with all its sub-parts) and no other, even if another question is nearer the centre or lower on the screen.`;
  } catch {
    return "";
  } finally {
    clearTimeout(timer);
  }
}

export async function callStudyAi(options: CallAiOptions): Promise<StudySolution & { seen: string; label: string; formulas: string[]; tables: Table[]; diagram: Diagram | null; cutOff: boolean }> {
  const apiKey = options.apiKey?.trim() || process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) throw new Error("No AI API key is configured.");

  const baseUrl = (process.env.OPENAI_BASE_URL?.trim() || "https://api.openai.com/v1").replace(/\/$/, "");
  const models = options.model?.trim() ? [options.model.trim()] : process.env.OPENAI_MODEL?.trim() ? [process.env.OPENAI_MODEL.trim()] : ["gpt-5.4-mini", "gpt-4.1"];
  let model = models[0];
  const hasImage = Boolean(options.imageData?.startsWith("data:image/"));

  const systemPrompt = [
    "You are StudyLens, an expert university tutor. The image is a live camera frame, usually a phone photographing a screen or paper: expect glare, tilt, blur, clutter and other UI around the question.",
    "TASK: solve ONE MAIN question at a time: the main question (e.g. Question 2) whose text sits closest to the centre of the image. EXCEPTION (highest priority): if you can see a mouse pointer/cursor, a drawn circle or highlight, or a finger/pen pointing at or on a particular question, answer THAT main question instead, wherever it is in the image. Solve ALL of its sub-parts (a), (b), (c)... together. Use the shared stem, data table or case study. Never answer a different main question. Read tables in the image very carefully, cell by cell.",
    "Questions are university level and of ANY type: multiple choice, true/false, fill-in, calculation, project management (critical path, float, crashing, earned value), accounting, finance, statistics, engineering, physics, chemistry, programming, proofs, case study, essay, discuss/explain/evaluate, diagrams.",
    "Project management questions follow the PMBOK Guide, 5th Edition (the course text): 5 process groups, 10 knowledge areas, 47 processes, and its exact terms, formulas and ITTOs (WBS, CPM, PERT = (O+4M+P)/6, EV formulas CV=EV-AC, SV=EV-PV, CPI=EV/AC, SPI=EV/PV, EAC=BAC/CPI, ETC=EAC-AC, VAC=BAC-EAC, TCPI). Use those names when answering. Mention agile and other practices where asked.",
    "ACCURACY IS CRITICAL. Work every calculation through fully and verify it before answering (forward and backward pass for networks, recompute totals, check units). Answers must be correct.",
    "ALWAYS show: the formulas used (formulas field), the full step-by-step working with the actual numbers substituted (steps field), any tables the working needs such as a schedule, ES/EF/LS/LF/float table, cost-slope table or crash table (tables field), and a diagram when it helps or the question asks for one (diagram field): e.g. a network diagram with every dependency drawn as an arrow, listing critical-path node ids in highlight. Essay questions: structured key points in steps, no diagram needed.",
    "Reading tables: transcribe every table cell exactly as printed, digit by digit, using the zoomed images. Make the FIRST entry in tables a table titled Data as read containing the given data exactly as you read it, so the student can check it. Sanity-check it (e.g. crash duration is not longer than normal duration, crash cost is not lower than normal cost; every predecessor exists) and re-read any cell that fails.",
    "MATCHING / CROSS-CONNECT questions (items listed on one side, shuffled answers on the other, connect each item to its answer): the answer field lists every pair, one per line, as item to answer (e.g. 1 -> C: Initiating). Also draw a diagram with the items as nodes in a LEFT column (x=18) and the answers as nodes in a RIGHT column (x=82), y evenly spaced from 6 to 54, and one edge from each item to its matching answer, so the connecting lines are drawn. Put the item or answer text in the node label (short, max 40 chars). Add a table with the columns Item and Matching answer.",
    "Diagram format: nodes on a grid where x is 0-100 (left to right) and y is 0-60 (top to bottom), laid out so arrows do not cross nodes; every edge connects two node ids. Keep node labels short (e.g. '01 | 4wk').",
    "The answer field is the compact FINAL answer for the main question: one line per sub-part starting with its letter, final numbers with units, no working. For essays give 3 to 6 short key points. Never leave answer empty if any question is visible. Only if there is truly no question text anywhere, set answer to an empty string.",
    "Set label ONLY from a question number or heading that is actually printed and visible in the frame (e.g. Question 2). If the heading is not visible, do NOT guess a number: label it by topic, e.g. Project network question. Set cutOff to true ONLY if the question text, answer options or a table is visibly cut off by the edge of the picture (a line or table runs off the frame, or the heading/last option is missing); otherwise false. Set seen to a short transcription (max 20 words) of the question text you read.",
    "Return only JSON, with the working fields written first and answer last, matching this type:",
    '{ label: string; seen: string; cutOff: boolean; formulas: string[]; steps: string[]; tables: {title:string; headers:string[]; rows:string[][]}[]; diagram: null | {title:string; nodes:{id:string;label:string;x:number;y:number}[]; edges:{from:string;to:string;label?:string}[]; highlight:string[]}; answer: string; detectedType: "multiple-choice"|"short-answer"|"worked"|"drawing"; confidence: number }',
  ].join("\n");

  const choiceText = options.choices?.length ? `\nProvided choices:\n${options.choices.map((choice) => `- ${choice}`).join("\n")}` : "";
  const typeText = options.questionType && options.questionType !== "auto" ? `\nRequested question type: ${options.questionType}` : "";
  const pointerHint = hasImage && options.imageData ? await locatePointer(apiKey, baseUrl, options.imageData) : "";
  const userText = `${pointerHint ? pointerHint + "\n" : ""}Question/OCR text:\n${options.prompt || "(no text provided; inspect the image)"}${typeText}${choiceText}`;

  const userContent = hasImage
    ? [
        { type: "text", text: userText },
        { type: "image_url", image_url: { url: options.imageData, detail: "high" } },
        ...(options.extraImages?.length
          ? [
              { type: "text", text: "The next images are zoomed overlapping halves of the SAME frame (first and second half). Use them to read small print, headings and every table digit exactly; they are not separate questions." },
              ...options.extraImages.map((u) => ({ type: "image_url", image_url: { url: u, detail: "high" } })),
            ]
          : []),
      ]
    : userText;

  let response: Response | null = null;
  let lastError = "AI request failed";
  const failures: string[] = [];
  for (const m of models) {
    model = m;
    const reasoning = /^(o\d|gpt-[5-9])/.test(m);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), reasoning ? 50_000 : 9_000);
    try {
      const res = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        signal: controller.signal,
        headers: { "content-type": "application/json", authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model: m,
          ...(reasoning ? { max_completion_tokens: 16000, reasoning_effort: "medium" } : { temperature: 0.1, max_tokens: 1500 }),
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
      failures.push(`${m}: ${lastError.slice(0, 150)}`);
    } catch (e) {
      lastError = e instanceof Error && e.name === "AbortError" ? "AI took too long" : e instanceof Error ? e.message : lastError;
      failures.push(`${m}: ${lastError.slice(0, 150)}`);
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
    cutOff: json.cutOff === true,
    label: asString(json.label).slice(0, 40),
    formulas: asStringArray(json.formulas).slice(0, 20),
    tables: normalizeTables(json.tables),
    diagram: normalizeDiagram(json.diagram),
    engine: `ai:${model}${failures.length ? ` | failed: ${failures.join(" ; ")}` : ""}`,
  };
}
