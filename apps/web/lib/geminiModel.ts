/** The stable Flash model: quick, reads photos and writes Bangla. */
const MODEL = 'gemini-3.8-flash';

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

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
      {
        method: 'POST',
        // In a header, so that the key never lands in a logged address
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(55_000),
      }
    );
    if (!response.ok) {
      console.error('[assistant] Gemini error', response.status);
      return null;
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
    console.error('[assistant] request failed', error instanceof Error ? error.name : 'unknown');
    return null;
  }
}
