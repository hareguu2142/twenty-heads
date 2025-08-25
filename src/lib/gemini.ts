// src/lib/gemini.ts
const PROXY =
  import.meta.env.VITE_GEMINI_PROXY_URL && import.meta.env.VITE_GEMINI_PROXY_URL !== ""
    ? import.meta.env.VITE_GEMINI_PROXY_URL
    : "/api/gemini";

export type YesNo = "예" | "아니오" | "모름";

export interface SecretPayload {
  secret: string;
  category: "object" | "food" | "animal" | "place" | "activity" | string;
  hint: string;
}

async function callGemini(body: Record<string, any>): Promise<string> {
  const res = await fetch(PROXY, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error || `Gemini error: ${res.status}`);
  }
  const data = await res.json();
  return String(data.text ?? "");
}

export async function generateSecret(): Promise<SecretPayload> {
  const prompt = [
    "You are the word picker for a Twenty Questions game.",
    "Pick exactly one SECRET TARGET WORD that is a common, everyday noun.",
    "Constraints:",
    "- Avoid proper nouns, brands, adults-only content, slang, and technical jargon.",
    "- Prefer 1 word (2 words max). Must be guessable via yes/no attributes.",
    "- Difficulty: medium; familiar to high school students.",
    "Return STRICT MINIFIED JSON ONLY in Korean or English like:",
    '{"secret":"연필","category":"object","hint":"문구류 중 하나"}',
    "No extra commentary."
  ].join("\n");

  const text = await callGemini({
    prompt,
    model: "gemini-2.5-flash",
    temperature: 1.0,
    topP: 0.95,
    responseMimeType: "application/json",
    // thinkingBudget: 0, // 원하면 비용↓
  });

  let obj: SecretPayload | null = null;
  try {
    obj = JSON.parse(text);
  } catch {
    // 재시도용 간단한 폴백
    const fallback = await callGemini({
      prompt:
        "Return ONLY valid minified JSON of the form " +
        '{"secret":"사과","category":"food","hint":"과일"}',
      model: "gemini-2.5-flash",
      temperature: 0.6,
      responseMimeType: "application/json",
    });
    obj = JSON.parse(fallback);
  }
  if (!obj?.secret) throw new Error("Failed to get secret");
  return obj;
}

export async function answerYesNo(secret: string, question: string): Promise<YesNo> {
  const prompt = [
    `Secret word: "${secret}"`,
    `Player question: "${question}"`,
    "Answer strictly with one of: 예, 아니오, 모름.",
    "- '예' if true for most typical instances.",
    "- '아니오' if false.",
    "- '모름' if ambiguous/subjective/not applicable.",
    "Return STRICT MINIFIED JSON ONLY:",
    '{"answer":"예"}',
    "Never reveal or mention the secret."
  ].join("\n");

  const text = await callGemini({
    prompt,
    model: "gemini-2.5-flash",
    temperature: 0.2,
    topP: 0.9,
    responseMimeType: "application/json",
  });

  const obj = JSON.parse(text);
  const a = obj?.answer as YesNo;
  if (a === "예" || a === "아니오" || a === "모름") return a;
  return "모름";
}

export async function checkGuess(secret: string, guess: string): Promise<boolean> {
  const prompt = [
    `Secret: "${secret}"`,
    `Guess: "${guess}"`,
    "Determine if the guess matches the secret allowing common synonyms and singular/plural variants.",
    'Return STRICT MINIFIED JSON ONLY: {"correct":true}',
    "Do not reveal the secret if incorrect."
  ].join("\n");

  const text = await callGemini({
    prompt,
    model: "gemini-2.5-flash",
    temperature: 0.1,
    topP: 0.9,
    responseMimeType: "application/json",
  });

  const obj = JSON.parse(text);
  return Boolean(obj?.correct);
}
