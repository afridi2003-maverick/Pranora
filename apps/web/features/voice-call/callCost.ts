/** What a call cost, from the token counts Google sends after each turn. */

/** Dollars for one million tokens of gemini-live-1 on the paid tier, December 2026. */
const PRICES = {
  audio: { input: 3, cached: 0.15, output: 12 },
  text: { input: 0.75, cached: 0.0375, output: 4.5 },
};
/** Only for showing an amount people here can picture. */
export const TAKA_PER_DOLLAR = 122;

interface ModalityTokens {
  modality?: string;
  tokens?: number;
}
export interface CallUsage {
  total_input_tokens?: number;
  input_tokens_by_modality?: ModalityTokens[];
  cached_tokens_by_modality?: ModalityTokens[];
  total_output_tokens?: number;
  output_tokens_by_modality?: ModalityTokens[];
  total_thought_tokens?: number;
}

/** Tokens whose kind is not given count as audio, the dearest, so the amount is never too low. */
function split(total: number | undefined, parts: ModalityTokens[] = []) {
  const text = parts
    .filter((part) => part.modality?.toLowerCase() === 'text')
    .reduce((sum, part) => sum + (part.tokens ?? 0), 0);
  const all = total ?? parts.reduce((sum, part) => sum + (part.tokens ?? 0), 0);
  return { text, audio: Math.max(0, all - text) };
}

export function costInDollars(usage: CallUsage): number {
  const input = split(usage.total_input_tokens, usage.input_tokens_by_modality);
  const cached = split(undefined, usage.cached_tokens_by_modality);
  const output = split(usage.total_output_tokens, usage.output_tokens_by_modality);
  let cost = (usage.total_thought_tokens ?? 0) * PRICES.text.output;
  for (const kind of ['audio', 'text'] as const) {
    const old = Math.min(cached[kind], input[kind]);
    cost += (input[kind] - old) * PRICES[kind].input + old * PRICES[kind].cached;
    cost += output[kind] * PRICES[kind].output;
  }
  return cost / 1_000_000;
}
