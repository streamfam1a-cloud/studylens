import type {
  DiagramPoint,
  QuestionTypeId,
  ResolvedQuestionType,
  StudySolution,
} from "./study-types";

const WORD_NUMBERS: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
};

function round(value: number, digits = 6): number {
  if (!Number.isFinite(value)) return Number.NaN;
  const factor = 10 ** digits;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

function normalizeMath(input: string): string {
  return input
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/−/g, "-")
    .replace(/–/g, "-")
    .replace(/\^/g, "^")
    .replace(/²/g, "^2")
    .replace(/π/g, "pi")
    .replace(/\bpi\b/gi, String(Math.PI))
    .replace(/√\s*\(([^()]+)\)/g, "sqrt($1)")
    .replace(/√\s*(-?\d+(?:\.\d+)?)/g, "sqrt($1)")
    .replace(/,/g, "")
    .replace(/\s+/g, " ");
}

type Token =
  | { kind: "number"; value: number }
  | { kind: "name"; value: string }
  | { kind: "op"; value: string }
  | { kind: "lparen" }
  | { kind: "rparen" };

function tokenizeMath(input: string): Token[] {
  const text = normalizeMath(input);
  const tokens: Token[] = [];
  let i = 0;

  while (i < text.length) {
    const ch = text[i];
    if (ch === " ") {
      i += 1;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let raw = "";
      while (i < text.length && /[0-9.]/.test(text[i])) raw += text[i++];
      const value = Number(raw);
      if (!Number.isFinite(value)) throw new Error(`Invalid number: ${raw}`);
      tokens.push({ kind: "number", value });
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let raw = "";
      while (i < text.length && /[a-zA-Z0-9]/.test(text[i])) raw += text[i++];
      tokens.push({ kind: "name", value: raw.toLowerCase() });
      continue;
    }
    if ("+-*/^".includes(ch)) {
      tokens.push({ kind: "op", value: ch });
      i += 1;
      continue;
    }
    if (ch === "(") {
      tokens.push({ kind: "lparen" });
      i += 1;
      continue;
    }
    if (ch === ")") {
      tokens.push({ kind: "rparen" });
      i += 1;
      continue;
    }
    throw new Error(`Unsupported character: ${ch}`);
  }
  return tokens;
}

const FUNCTIONS: Record<string, (x: number) => number> = {
  sqrt: Math.sqrt,
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  abs: Math.abs,
  log: Math.log10,
  ln: Math.log,
};

function evaluateMath(input: string, x = 0): number {
  const tokens = tokenizeMath(input);
  let pos = 0;

  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseExpression(): number {
    let value = parseTerm();
    while (peek()?.kind === "op" && ["+", "-"].includes((peek() as { value: string }).value)) {
      const op = (consume() as { value: string }).value;
      const right = parseTerm();
      value = op === "+" ? value + right : value - right;
    }
    return value;
  }

  function parseTerm(): number {
    let value = parseFactor();
    while (true) {
      const token = peek();
      if (token?.kind === "op" && ["*", "/"].includes(token.value)) {
        const op = (consume() as { value: string }).value;
        const right = parseFactor();
        value = op === "*" ? value * right : value / right;
        continue;
      }
      if (token && (token.kind === "number" || token.kind === "name" || token.kind === "lparen")) {
        const right = parseFactor();
        value *= right;
        continue;
      }
      break;
    }
    return value;
  }

  function parseFactor(): number {
    const token = peek();
    if (token?.kind === "op" && token.value === "-") {
      consume();
      return -parseFactor();
    }
    if (token?.kind === "op" && token.value === "+") {
      consume();
      return parseFactor();
    }

    let base = parsePrimary();
    if (peek()?.kind === "op" && (peek() as { value: string }).value === "^") {
      consume();
      const exponent = parseFactor();
      base = base ** exponent;
    }
    return base;
  }

  function parsePrimary(): number {
    const token = consume();
    if (!token) throw new Error("Incomplete expression");
    if (token.kind === "number") return token.value;
    if (token.kind === "name") {
      if (token.value === "x") return x;
      const fn = FUNCTIONS[token.value];
      if (!fn) throw new Error(`Unknown symbol: ${token.value}`);
      if (peek()?.kind !== "lparen") throw new Error(`Missing parentheses for ${token.value}`);
      consume();
      const argument = parseExpression();
      if (consume()?.kind !== "rparen") throw new Error("Missing closing parenthesis");
      return fn(argument);
    }
    if (token.kind === "lparen") {
      const value = parseExpression();
      if (consume()?.kind !== "rparen") throw new Error("Missing closing parenthesis");
      return value;
    }
    throw new Error("Unexpected token");
  }

  const result = parseExpression();
  if (pos !== tokens.length) throw new Error("Could not parse the complete expression");
  if (!Number.isFinite(result)) throw new Error("The calculation is not finite");
  return result;
}

function extractChoiceList(raw: string, explicit?: string[]): { choices: string[]; stem: string } {
  if (explicit && explicit.filter(Boolean).length >= 2) {
    return { choices: explicit.map((choice) => choice.trim()).filter(Boolean), stem: raw.trim() };
  }

  const lines = raw.split(/\r?\n/);
  const choices: string[] = [];
  let firstChoiceLine = -1;
  const choicePattern = /^\s*(?:\(?([A-Fa-f])\)?[\.\)\:：]|([1-6])[\.\)\:：])\s+(.+?)\s*$/;

  lines.forEach((line, index) => {
    const match = line.match(choicePattern);
    if (match) {
      if (firstChoiceLine === -1) firstChoiceLine = index;
      const label = match[1] ? match[1].toUpperCase() : match[2];
      choices.push(`${label}. ${match[3].trim()}`);
    }
  });

  if (choices.length >= 2 && firstChoiceLine > 0) {
    return { choices, stem: lines.slice(0, firstChoiceLine).join("\n").trim() };
  }

  const inline = raw.match(/(?:^|\s)([A-Fa-f])[\.\)]\s+([^A-F\n]{1,120}?)(?=\s+[A-Fa-f][\.\)]|$)/g);
  if (inline && inline.length >= 2) {
    const parsed = inline.map((item) => item.trim());
    const firstIndex = raw.indexOf(inline[0]);
    return { choices: parsed, stem: raw.slice(0, firstIndex).trim() };
  }

  return { choices: [], stem: raw.trim() };
}

function extractCoordinates(text: string): DiagramPoint[] {
  const points: DiagramPoint[] = [];
  const pattern = /(?:([A-Z])[\s:=-]*)?\(\s*(-?\d+(?:\.\d+)?)\s*[,;]\s*(-?\d+(?:\.\d+)?)\s*\)/g;
  for (const match of text.matchAll(pattern)) {
    points.push({
      label: match[1] || `P${points.length + 1}`,
      x: Number(match[2]),
      y: Number(match[3]),
    });
  }
  return points;
}

function solvePercentage(text: string): string | null {
  const match = text.match(/(-?\d+(?:\.\d+)?)\s*%\s*of\s*(-?\d+(?:\.\d+)?)/i);
  if (!match) return null;
  const percent = Number(match[1]);
  const whole = Number(match[2]);
  const result = round((percent / 100) * whole);
  return `${percent}% of ${whole} = ${result}`;
}

function solveGeometry(text: string): string | null {
  const circleRadius = text.match(/(?:area|circumference|radius).*?radius\s*(?:is|=|:)?\s*(-?\d+(?:\.\d+)?)/i)
    || text.match(/radius\s*(?:is|=|:)?\s*(-?\d+(?:\.\d+)?).*?(area|circumference)/i);
  if (/circle/i.test(text) && circleRadius) {
    const r = Number(circleRadius[1] ?? circleRadius[2]);
    if (/circumference/i.test(text)) return `Circumference = 2πr = 2π(${r}) ≈ ${round(2 * Math.PI * r)}`;
    return `Area = πr² = π(${r})² ≈ ${round(Math.PI * r * r)}`;
  }

  const rectangle = text.match(/(?:rectangle|rectangular).*?(?:length|l)\s*(?:is|=|:)?\s*(-?\d+(?:\.\d+)?).*?(?:width|w)\s*(?:is|=|:)?\s*(-?\d+(?:\.\d+)?)/i)
    || text.match(/(?:length|l)\s*(?:is|=|:)?\s*(-?\d+(?:\.\d+)?).*?(?:width|w)\s*(?:is|=|:)?\s*(-?\d+(?:\.\d+)?).*rectangle/i);
  if (rectangle && /area/i.test(text)) {
    const length = Number(rectangle[1]);
    const width = Number(rectangle[2]);
    return `Rectangle area = length × width = ${length} × ${width} = ${round(length * width)} square units`;
  }

  const triangle = text.match(/(?:triangle).*?base\s*(?:is|=|:)?\s*(-?\d+(?:\.\d+)?).*?height\s*(?:is|=|:)?\s*(-?\d+(?:\.\d+)?)/i);
  if (triangle && /area/i.test(text)) {
    const base = Number(triangle[1]);
    const height = Number(triangle[2]);
    return `Triangle area = ½ × base × height = ½ × ${base} × ${height} = ${round((base * height) / 2)} square units`;
  }
  return null;
}

function extractEquation(text: string): string | null {
  const lines = text.split(/\r?\n|[?!.]\s+/);
  for (const rawLine of lines) {
    const line = rawLine.replace(/^[^=0-9xX(]*?(?=[-+]?\d|x\b)/, "").trim();
    if (line.includes("=") && /[0-9xX]/.test(line) && /[-+*/^()xX]/.test(line)) {
      const candidate = line.split(/[?]/)[0].replace(/[^0-9xX+\-*/^().=\s]/g, "").trim();
      if (candidate.split("=").length === 2 && candidate.replace(/[^\d]/g, "").length > 0) return candidate;
    }
  }
  const inline = text.match(/[-+()0-9.xX\s]*\d[-+()0-9.xX\s]*=[-+()0-9.xX\s\d?]+/);
  return inline ? inline[0].replace(/\?.*$/, "").trim() : null;
}

function solveEquation(equation: string): { answer: string; steps: string[] } | null {
  const [leftRaw, rightRaw] = equation.split("=");
  if (!leftRaw || !rightRaw) return null;
  const left = normalizeMath(leftRaw.replace(/x/gi, "x"));
  const right = normalizeMath(rightRaw.replace(/x/gi, "x"));
  const difference = (x: number) => evaluateMath(left, x) - evaluateMath(right, x);

  try {
    const f0 = difference(0);
    const f1 = difference(1);
    const f2 = difference(2);
    const a = (f2 - 2 * f1 + f0) / 2;
    const b = f1 - f0 - a;
    const c = f0;

    if (Math.abs(a) > 1e-7) {
      const discriminant = b * b - 4 * a * c;
      if (discriminant < -1e-7) return { answer: "No real solution", steps: [`The quadratic discriminant is ${round(discriminant)}, which is negative.`] };
      const rootA = (-b + Math.sqrt(Math.max(0, discriminant))) / (2 * a);
      const rootB = (-b - Math.sqrt(Math.max(0, discriminant))) / (2 * a);
      const roots = Math.abs(rootA - rootB) < 1e-6 ? [`x = ${round(rootA)}`] : [`x = ${round(rootA)}`, `x = ${round(rootB)}`];
      return {
        answer: roots.join(" and "),
        steps: [
          `Rewrite as ${round(a)}x² + (${round(b)})x + (${round(c)}) = 0.`,
          `Apply x = (-b ± √(b² - 4ac)) / 2a with a=${round(a)}, b=${round(b)}, c=${round(c)}.`,
          `Discriminant = ${round(discriminant)}.`,
          ...roots.map((root) => `Obtain ${root}.`),
        ],
      };
    }

    if (Math.abs(b) < 1e-7) {
      if (Math.abs(c) < 1e-7) return { answer: "All real numbers", steps: ["The equation simplifies to 0 = 0, so every real x works."] };
      return { answer: "No solution", steps: [`The equation simplifies to ${round(c)} = 0, which is false.`] };
    }

    const root = round(-c / b);
    return {
      answer: `x = ${root}`,
      steps: [
        `Collect x terms and constants: coefficient of x ≈ ${round(b)}, constant ≈ ${round(c)}.`,
        `Solve ${round(b)}x + (${round(c)}) = 0.`,
        `x = ${round(-c)} / ${round(b)} = ${root}.`,
        `Check: substituting x = ${root} makes both sides ${round(evaluateMath(left, root))}.`,
      ],
    };
  } catch {
    return null;
  }
}

function extractArithmetic(text: string): string | null {
  const cleaned = text
    .replace(/^(what is|calculate|compute|evaluate|solve|simplify)\s*/i, "")
    .replace(/\?+$/g, "")
    .trim();
  try {
    if (/^[-+*/^()0-9.\s]+$/.test(cleaned) && /\d/.test(cleaned)) {
      const value = evaluateMath(cleaned);
      return `${cleaned.replace(/\s+/g, " ")} = ${round(value)}`;
    }
  } catch {
    // Continue to expression scanning.
  }

  const matches = text.match(/(?:-?\d+(?:\.\d+)?\s*(?:[-+*/^×÷]\s*)?)+/g) ?? [];
  for (const candidateRaw of matches) {
    const candidate = candidateRaw.trim();
    if (candidate.length < 3 || !/[-+*/^×÷]/.test(candidate)) continue;
    try {
      return `${candidate} = ${round(evaluateMath(candidate))}`;
    } catch {
      // Try next candidate.
    }
  }
  return null;
}

function solveWorkedLocal(prompt: string): { answer: string; steps: string[]; confidence: number } | null {
  const percentage = solvePercentage(prompt);
  if (percentage) {
    const [left, result] = percentage.split(" = ");
    return { answer: percentage, steps: [`Identify the part and whole in “${left}”.`, `Convert the percentage to a decimal and multiply.`, `Result: ${result}.`], confidence: 94 };
  }

  const geometry = solveGeometry(prompt);
  if (geometry) {
    return { answer: geometry, steps: ["Identify the geometry formula and given measurements.", "Substitute the values with units preserved.", geometry], confidence: 88 };
  }

  const equation = extractEquation(prompt);
  if (equation) {
    const solved = solveEquation(equation);
    if (solved) return { ...solved, confidence: 91 };
  }

  const arithmetic = extractArithmetic(prompt);
  if (arithmetic) {
    return { answer: arithmetic, steps: ["Normalize operations and parentheses.", "Evaluate multiplication/division before addition/subtraction.", arithmetic], confidence: 90 };
  }

  const wordNumber = prompt.match(/\b(one|two|three|four|five|six|seven|eight|nine|ten)\s+(plus|minus|times|multiplied by|divided by)\s+(one|two|three|four|five|six|seven|eight|nine|ten)\b/i);
  if (wordNumber) {
    const a = WORD_NUMBERS[wordNumber[1].toLowerCase()];
    const op = wordNumber[2].toLowerCase();
    const b = WORD_NUMBERS[wordNumber[3].toLowerCase()];
    const result = op.includes("plus") ? a + b : op.includes("minus") ? a - b : op.includes("times") || op.includes("multiplied") ? a * b : a / b;
    return { answer: `${a} ${op} ${b} = ${round(result)}`, steps: ["Convert number words to digits.", "Apply the requested operation.", `Result: ${round(result)}.`], confidence: 82 };
  }

  return null;
}

function numericChoiceMatch(answer: string, choices: string[]): string | null {
  const answerNumbers = answer.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
  if (!answerNumbers.length) return null;
  let best: { choice: string; distance: number } | null = null;
  for (const choice of choices) {
    const numbers = choice.match(/-?\d+(?:\.\d+)?/g)?.map(Number) ?? [];
    for (const choiceNumber of numbers) {
      for (const answerNumber of answerNumbers) {
        const distance = Math.abs(choiceNumber - answerNumber);
        if (!best || distance < best.distance) best = { choice, distance };
      }
    }
  }
  return best && best.distance < 0.01 ? best.choice : null;
}

function contentWords(text: string): string[] {
  const stop = new Set(["what", "which", "of", "the", "a", "an", "is", "are", "was", "were", "and", "or", "to", "in", "on", "for", "with", "this", "that", "these", "those", "it", "as", "at", "by", "from", "how", "why", "when", "where", "does", "do", "did"]);
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, " ").split(/\s+/).filter((word) => word.length > 2 && !stop.has(word));
}

function bestKeywordChoice(stem: string, choices: string[]): { choice: string; score: number } | null {
  const stemWords = new Set(contentWords(stem));
  let best: { choice: string; score: number } | null = null;
  for (const choice of choices) {
    const choiceWords = contentWords(choice.replace(/^[a-f1-6][\.\):]\s*/i, ""));
    const score = choiceWords.filter((word) => stemWords.has(word)).length / Math.max(1, choiceWords.length);
    if (!best || score > best.score) best = { choice, score };
  }
  return best && best.score > 0.34 ? best : null;
}

export function detectQuestionType(prompt: string, choices: string[], forced?: QuestionTypeId): ResolvedQuestionType {
  if (forced && forced !== "auto") return forced;
  const text = prompt.toLowerCase();
  const points = extractCoordinates(prompt);
  if (points.length >= 2 || /connect\s+(the\s+)?(points|dots)|draw\s+(a\s+)?(graph|line|scatter)|plot\s+the|coordinate plane/i.test(text)) return "drawing";
  if (choices.length >= 2) return "multiple-choice";
  if (/(solve|calculate|compute|simplify|evaluate|equation|formula|area|perimeter|volume|derivative|integral|factor|slope|percentage|percent|ratio|\d\s*[-+*/^=]\s*\d|x\s*=)/i.test(text)) return "worked";
  return "short-answer";
}

export function solveLocally(input: { prompt: string; questionType?: QuestionTypeId; choices?: string[] }): StudySolution {
  const parsed = extractChoiceList(input.prompt, input.choices);
  const prompt = parsed.stem || input.prompt;
  const choices = parsed.choices;
  const detectedType = detectQuestionType(prompt, choices, input.questionType);
  const warnings: string[] = [];
  const base = {
    choices,
    engine: "local-study-engine",
    warnings,
  };

  if (detectedType === "drawing") {
    const points = extractCoordinates(input.prompt);
    if (points.length >= 2) {
      const ordered = points.map((point, index) => `${point.label ?? `P${index + 1}`}(${point.x}, ${point.y})`);
      return {
        ...base,
        detectedType,
        diagramPoints: points,
        answer: `Connect in this order: ${ordered.join(" → ")}`,
        explanation: "The coordinate pairs were extracted in the order they appear. Plot each point, then join consecutive points with straight segments unless the prompt specifies another rule.",
        steps: [
          ...points.map((point, index) => `${index + 1}. Plot ${point.label ?? `P${index + 1}`} at (${point.x}, ${point.y}).`),
          `Connect ${points.map((point) => point.label).join(" → ")}.`,
          "Check the resulting shape against the labels or requested pattern.",
        ],
        confidence: 78,
      };
    }
    return {
      ...base,
      detectedType,
      answer: "List the coordinate pairs or connect an AI vision model to interpret the diagram.",
      explanation: "The local engine can accurately plot and connect numeric coordinate pairs, but it cannot infer hidden points from a photo of an arbitrary hand-drawn diagram.",
      steps: ["Tap Edit question.", "Transcribe each point as Label(x, y), for example A(1, 3).", "Run Scan again to generate the connection order and preview."],
      confidence: 24,
      warnings: ["Diagram interpretation requires coordinates or a vision-capable AI connection."],
    };
  }

  const worked = solveWorkedLocal(prompt);

  if (detectedType === "multiple-choice") {
    if (worked) {
      const matched = numericChoiceMatch(worked.answer, choices);
      if (matched) {
        return { ...base, detectedType, answer: matched, explanation: worked.answer, steps: worked.steps, confidence: 88 };
      }
      return {
        ...base,
        detectedType,
        answer: worked.answer,
        explanation: "The local engine solved the quantitative stem, but could not confidently match the result to one listed option.",
        steps: [...worked.steps, "Compare the result with every option, including equivalent forms and units."],
        confidence: 64,
        warnings: ["No exact option match was found."],
      };
    }

    const keyword = bestKeywordChoice(prompt, choices);
    if (keyword) {
      return {
        ...base,
        detectedType,
        answer: keyword.choice,
        explanation: "This is a transparent keyword-based local guess, not a verified subject-matter answer. For graded practice, connect an AI model or consult the source explanation.",
        steps: ["Separate the question stem from the options.", "Eliminate options that do not match the requested category, units, or time period.", "Review the highlighted keyword overlap before relying on this choice."],
        confidence: Math.round(35 + keyword.score * 35),
        warnings: ["Keyword matching cannot reliably answer conceptual multiple-choice questions."],
      };
    }

    return {
      ...base,
      detectedType,
      answer: "AI model or answer key needed for a reliable choice.",
      explanation: "No numeric solution or dependable keyword signal was available locally. Connect an AI model in Settings, or add the official explanation/answer key to your study session.",
      steps: ["Check that OCR captured all options.", "Add your own API key or configure OPENAI_API_KEY on the server.", "Re-run analysis for a model-generated explanation."],
      confidence: 18,
      warnings: ["The local engine did not guess an unsupported answer."],
    };
  }

  if (detectedType === "worked") {
    if (worked) {
      return {
        ...base,
        detectedType,
        ...worked,
        explanation: `The local study engine produced a worked result with ${worked.confidence}% confidence.`,
      };
    }
    return {
      ...base,
      detectedType,
      answer: "A solvable formula or complete expression is needed.",
      explanation: "The wording looks like a worked problem, but the local safe parser could not identify a complete calculation. Add the exact equation, values, units, or connect an AI model.",
      steps: ["Transcribe the formula and all given values.", "State the requested unit or unknown.", "Try expressions such as “Solve 3x + 7 = 22” or “Area of a circle with radius 5”."],
      confidence: 20,
      warnings: ["No unsupported calculation was generated."],
    };
  }

  if (worked) {
    return {
      ...base,
      detectedType: "short-answer",
      ...worked,
      explanation: "The local study engine found a quantitative answer in the written prompt.",
    };
  }

  return {
    ...base,
    detectedType: "short-answer",
    answer: "A reliable answer requires a knowledge source or AI model.",
    explanation: "The local engine handles calculations, coordinate prompts, and structured study steps. For arbitrary factual or written-response questions, connect an AI model or use the built-in knowledge lookup when available.",
    steps: ["Check the captured text for missing words.", "Add context such as subject, chapter, or required answer length.", "Connect an AI model for a full written response."],
    confidence: 16,
    warnings: ["This fallback is a study workflow response, not a fabricated answer."],
  };
}
