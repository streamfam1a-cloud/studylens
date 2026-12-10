import type { StudySource } from "./study-types";

export interface KnowledgeResult {
  answer: string;
  explanation: string;
  source: StudySource;
  confidence: number;
}

function cleanQuery(prompt: string): string {
  const firstLine = prompt.split(/\r?\n/)[0] ?? prompt;
  let query = firstLine
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 180);

  query = query.replace(/\s+\b(?:in|using|with|within)\b[^.?!]*\b(?:sentences?|words?|paragraphs?|steps?|examples?|points?|terms?)\b.*$/i, "");
  query = query.replace(/\b(?:step by step|with examples?|in simple terms|for (?:a )?student[s]?)\b.*$/i, "");
  query = query.replace(/^(?:please\s+)?(?:can|could)\s+you\s+/i, "");
  query = query.replace(/^(?:explain|describe|define|discuss|summari[sz]e|tell me about)\s+/i, "");
  query = query.replace(/^what\s+(?:is|are|was|were)\s+/i, "");
  query = query.replace(/^what\s+(.+?)\s+(?:is|are|was|were)$/i, "$1");
  query = query.replace(/^(?:who|when|where|why|how|which)\s+(?:is|are|was|were|does|do|did|happened|caused)?\s*/i, "");
  query = query.replace(/^(?:the meaning of|meaning of|definition of)\s+/i, "");
  query = query
    .replace(/[?!.]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();

  return query.slice(0, 140);
}

async function fetchJson(url: string, timeoutMs = 7000): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { accept: "application/json", "user-agent": "StudyLens/1.0 (+study-support app)" },
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`Knowledge request failed: ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function lookupKnowledge(prompt: string): Promise<KnowledgeResult | null> {
  const query = cleanQuery(prompt);
  if (query.length < 3 || /\d\s*[-+*/^=]/.test(query)) return null;

  try {
    const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      query,
    )}&srlimit=1&format=json&origin=*`;
    const searchData = (await fetchJson(searchUrl)) as {
      query?: { search?: Array<{ title?: string }> };
    };
    const title = searchData.query?.search?.[0]?.title;
    if (!title) return null;

    const summaryUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`;
    const summary = (await fetchJson(summaryUrl)) as {
      extract?: string;
      content_urls?: { desktop?: { page?: string } };
    };
    if (!summary.extract) return null;

    const sentences = summary.extract.match(/[^.!?]+[.!?]+/g) ?? [summary.extract];
    const answer = sentences.slice(0, 2).join(" ").trim();
    return {
      answer,
      explanation: `A concise knowledge summary for “${title}”. Use this as a study starting point, then compare it with class notes and required sources.`,
      source: {
        title,
        url: summary.content_urls?.desktop?.page ?? `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/\s/g, "_"))}`,
        publisher: "Wikipedia",
      },
      confidence: 72,
    };
  } catch {
    return null;
  }
}
