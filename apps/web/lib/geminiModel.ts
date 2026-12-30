/** The quick model answers first. The larger one joins when it fails or is slow. */
const FAST = 'gemini-3.5-flash-lite';
const BACKUP = 'gemini-3.8-flash';
const BACKUP_AFTER = 6_000;
/** For both together, so that the page never waits longer than this. */
const TIME_LIMIT = 30_000;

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

export type GeminiResult = { answer: unknown } | { failure: string };

/** Holds only the model, the status and Google's error type: never the message or the key. */
class GeminiFailure extends Error {
  readonly keyRefused: boolean;
  constructor(reason: string, keyRefused = false) {
    super(reason);
    this.keyRefused = keyRefused;
  }
}

/** Asks Google Gemini and returns the first usable JSON answer, or the reasons why there is none. */
export async function askGemini(question: GeminiQuestion, apiKey: string): Promise<GeminiResult> {
  const finished = new AbortController();
  const signal = AbortSignal.any([finished.signal, AbortSignal.timeout(TIME_LIMIT)]);
  let timer: ReturnType<typeof setTimeout> | undefined;

  const fast = callModel(FAST, requestBody(question, true), apiKey, signal);
  const slow = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, BACKUP_AFTER);
  });
  const backup = Promise.race([slow, fast.then(() => slow)]).then(
    () => callModel(BACKUP, requestBody(question, false), apiKey, signal),
    (failure: GeminiFailure) => {
      // A refused key is refused for every model
      if (failure.keyRefused) throw failure;
      return callModel(BACKUP, requestBody(question, false), apiKey, signal);
    }
  );

  try {
    return { answer: await Promise.any([fast, backup]) };
  } catch (error) {
    const reasons = (error as AggregateError).errors.map((e: Error) => e.message);
    const failure = [...new Set(reasons)].join('; ');
    console.error('[assistant] Gemini gave no answer:', failure);
    return { failure };
  } finally {
    clearTimeout(timer);
    finished.abort();
  }
}

/**
 * Google can refuse a schema as too complex. The backup therefore gets it as text; the caller
 * checks the shape of every answer anyway.
 */
function requestBody(question: GeminiQuestion, enforceSchema: boolean): string {
  const { $schema: _unsupported, ...schema } = question.schema;
  const system = enforceSchema
    ? question.system
    : `${question.system}\n\n# Output\nReturn one JSON object that follows this JSON Schema:\n${JSON.stringify(schema)}`;
  return JSON.stringify({
    systemInstruction: { parts: [{ text: system }] },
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
      ...(enforceSchema && { responseJsonSchema: schema }),
      thinkingConfig: { thinkingLevel: 'low' },
    },
  });
}

async function callModel(
  model: string,
  body: string,
  apiKey: string,
  signal: AbortSignal
): Promise<unknown> {
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        // In a header, so that the key never lands in a logged address
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body,
        signal,
      }
    );
    if (!response.ok) {
      const type = (await response.json().catch(() => null))?.error?.status ?? '';
      const keyRefused = response.status === 401 || response.status === 403;
      throw new GeminiFailure(`${model} ${response.status} ${type}`.trim(), keyRefused);
    }
    const candidate = (await response.json())?.candidates?.[0];
    if (candidate?.finishReason !== 'STOP') {
      throw new GeminiFailure(`${model} ${candidate?.finishReason ?? 'blocked'}`);
    }
    const parts: { text?: string; thought?: boolean }[] = candidate.content?.parts ?? [];
    return JSON.parse(
      parts
        .filter((p) => !p.thought)
        .map((p) => p.text ?? '')
        .join('')
    );
  } catch (error) {
    if (error instanceof GeminiFailure) throw error;
    throw new GeminiFailure(`${model} ${error instanceof Error ? error.name : 'unknown'}`);
  }
}
