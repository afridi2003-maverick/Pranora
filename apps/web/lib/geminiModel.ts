/**
 * Tried in this order. The lighter model steps in when the first is busy, over its limit or too
 * slow. Together they stay under the 60 seconds the route may take.
 */
const MODELS = [
  { id: 'gemini-3.8-flash', timeout: 25_000 },
  { id: 'gemini-3.5-flash-lite', timeout: 25_000 },
];

export interface GeminiQuestion {
  system: string;
  history: { role: 'user' | 'assistant'; text: string }[];
  /** The parts of the newest message, in order. */
  texts: string[];
  /** Base64 JPEG. */
  photo?: string | null;
  /** JSON Schema the answer must follow. */
  schema: Record<string, unknown>;
}

/** Asks Google Gemini. Returns the parsed JSON, or null; the reason is logged without the message. */
export async function askGemini(question: GeminiQuestion, apiKey: string): Promise<unknown> {
  const { $schema: _unsupported, ...schema } = question.schema;
  const body = {
    systemInstruction: { parts: [{ text: question.system }] },
    contents: [
      ...question.history.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.text }],
      })),
      {
        role: 'user',
        parts: [
          ...(question.photo
            ? [{ inlineData: { mimeType: 'image/jpeg', data: question.photo } }]
            : []),
          ...question.texts.map((text) => ({ text })),
        ],
      },
    ],
    generationConfig: {
      maxOutputTokens: 8000,
      responseMimeType: 'application/json',
      responseJsonSchema: schema,
      thinkingConfig: { thinkingLevel: question.photo ? 'medium' : 'low' },
    },
  };

  for (const model of MODELS) {
    const result = await callModel(model, JSON.stringify(body), apiKey);
    if (result !== 'try next') return result;
  }
  return null;
}

async function callModel(
  model: (typeof MODELS)[number],
  body: string,
  apiKey: string
): Promise<unknown> {
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model.id}:generateContent`,
      {
        method: 'POST',
        // In a header, so that the key never lands in a logged address
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body,
        signal: AbortSignal.timeout(model.timeout),
      }
    );
    if (!response.ok) {
      const reason = (await response.json().catch(() => null))?.error?.status;
      console.error('[assistant] Gemini error', model.id, response.status, reason ?? '');
      // A refused key or a wrong request fails the same way on every model
      return [408, 429].includes(response.status) || response.status >= 500 ? 'try next' : null;
    }
    const candidate = (await response.json())?.candidates?.[0];
    if (candidate?.finishReason !== 'STOP') {
      console.error('[assistant] no usable answer', candidate?.finishReason ?? 'blocked');
      return null;
    }
    const parts: { text?: string; thought?: boolean }[] = candidate.content?.parts ?? [];
    return JSON.parse(
      parts
        .filter((p) => !p.thought)
        .map((p) => p.text ?? '')
        .join('')
    );
  } catch (error) {
    const name = error instanceof Error ? error.name : 'unknown';
    console.error('[assistant] request failed', model.id, name);
    // Broken JSON is an answer too; only a timeout or a lost connection is worth another try
    return name === 'SyntaxError' ? null : 'try next';
  }
}
