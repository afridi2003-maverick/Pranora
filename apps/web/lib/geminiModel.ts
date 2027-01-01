/** The quick model answers first. The larger one joins when it fails or is slow. */
const FAST = 'gemini-3.5-flash-lite';
const BACKUP = 'gemini-3.8-flash';
const BACKUP_AFTER = 6_000;
/** For all tries together, so that the page never waits longer than this. */
const TIME_LIMIT = 30_000;
/** A busy model can also hang, so one try may not use up all the time. */
const TRY_LIMIT = 14_000;
/** Waits before the second and third try, in milliseconds. */
const RETRY_WAITS = [1_000, 2_500];

export interface GeminiQuestion {
  system: string;
  history: { role: 'user' | 'assistant'; text: string }[];
  /** The parts of the newest message, in order. */
  texts: string[];
  /** Base64 JPEG. */
  photo?: string | null;
  /** Base64 M4A. */
  sound?: string | null;
  /** JSON Schema the answer must follow. */
  schema: Record<string, unknown>;
}

export type GeminiResult = { answer: unknown } | { failure: string };

/** Holds only the model, the status and Google's error type: never the message or the key. */
class GeminiFailure extends Error {
  /** "busy" can pass in a moment, "key" fails for every model, "answer" would fail the same way again. */
  readonly kind: 'busy' | 'key' | 'answer';
  constructor(reason: string, kind: 'busy' | 'key' | 'answer') {
    super(reason);
    this.kind = kind;
  }
}

/** Asks Google Gemini and returns the first usable JSON answer, or the reasons why there is none. */
export async function askGemini(question: GeminiQuestion, apiKey: string): Promise<GeminiResult> {
  const finished = new AbortController();
  const signal = AbortSignal.any([finished.signal, AbortSignal.timeout(TIME_LIMIT)]);
  let startBackup = () => {};
  const backupNeeded = new Promise<void>((resolve) => {
    startBackup = resolve;
  });
  const timer = setTimeout(startBackup, BACKUP_AFTER);

  const fast = callWithRetries(FAST, requestBody(question, true), apiKey, signal, startBackup);
  // A refused key ends the race at once: it is refused for every model
  const backup = Promise.race([backupNeeded, fast.then(() => backupNeeded)]).then(() =>
    callWithRetries(BACKUP, requestBody(question, false), apiKey, signal)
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
          ...(question.sound
            ? [{ inlineData: { mimeType: 'audio/m4a', data: question.sound } }]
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

/** Tries again while Google is busy. `onFailure` runs after each failure except a refused key. */
async function callWithRetries(
  model: string,
  body: string,
  apiKey: string,
  signal: AbortSignal,
  onFailure?: () => void
): Promise<unknown> {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await callModel(model, body, apiKey, signal);
    } catch (error) {
      const failure = error as GeminiFailure;
      if (failure.kind !== 'key') onFailure?.();
      const wait = RETRY_WAITS[attempt];
      if (failure.kind !== 'busy' || wait === undefined || signal.aborted) throw failure;
      // Up to a third longer, so that many people do not try again at the same moment
      await new Promise((resolve) => setTimeout(resolve, wait * (1 + Math.random() / 3)));
      if (signal.aborted) throw failure;
    }
  }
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
        signal: AbortSignal.any([signal, AbortSignal.timeout(TRY_LIMIT)]),
      }
    );
    if (!response.ok) {
      const type = (await response.json().catch(() => null))?.error?.status ?? '';
      const { status } = response;
      const isBusy = status === 408 || status === 429 || status >= 500;
      const kind = status === 401 || status === 403 ? 'key' : isBusy ? 'busy' : 'answer';
      throw new GeminiFailure(`${model} ${status} ${type}`.trim(), kind);
    }
    const candidate = (await response.json())?.candidates?.[0];
    if (candidate?.finishReason !== 'STOP') {
      throw new GeminiFailure(`${model} ${candidate?.finishReason ?? 'blocked'}`, 'answer');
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
    const name = error instanceof Error ? error.name : 'unknown';
    // Everything but broken JSON is a timeout or a lost connection
    throw new GeminiFailure(`${model} ${name}`, name === 'SyntaxError' ? 'answer' : 'busy');
  }
}
