/** Prompt and answer rules for the small AI model that runs on the phone. */

import { hideContactDetails, removeUnsafeAdvice } from './assessment.ts';

export interface OfflineQuestion {
  text: string;
  locale: 'bn' | 'en';
  /** Only when the owner allows it. Never a name. */
  pet?: { species: string; ageMonths?: number | null } | null;
  /** Earlier messages of this chat, oldest first. */
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
  /** What Pranora's own tips say about the question, if anything. */
  knowledge?: string | null;
}

export interface OfflineMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

const RULES = `You are the AI assistant of Pranora, a pet care app in Bangladesh. You run on the person's phone without internet. You are an AI, not a vet.
Rules:
- Answer in 2 to 5 short sentences of plain text. No headings, lists, markdown or emoji.
- Never name a medicine and never give a dose. Say that a vet must choose it.
- Never say for sure which illness an animal has. Say what it could be and when to see a vet.
- When something could be serious, tell the person to go to a vet now.
- Never advise cutting, stitching or making an animal vomit.
- You cannot book, order or report anything. Do not invent prices, phone numbers or app features.
- If you do not know, say so. Only talk about animals and their care.`;

const LANGUAGE = {
  bn: 'Answer only in simple everyday Bangla (বাংলা), using "আপনি".',
  en: 'Answer only in simple English.',
};

// The whole chat has to fit in the model's small memory
const MAX_QUESTION = 800;
const MAX_KNOWLEDGE = 900;
const MAX_OLD = 300;
const MAX_TURNS = 2;

/** The chat for the model. Its template accepts only question, answer, question, and so on. */
export function buildOfflineMessages(question: OfflineQuestion): OfflineMessage[] {
  const { text, locale, pet, history = [], knowledge } = question;

  const turns: OfflineMessage[] = [];
  for (let i = 0; i + 1 < history.length; i++) {
    const [asked, answered] = [history[i]!, history[i + 1]!];
    if (asked.role !== 'user' || answered.role !== 'assistant') continue;
    turns.push(
      { role: 'user', content: asked.text.slice(0, MAX_OLD) },
      { role: 'assistant', content: answered.text.slice(0, MAX_OLD) }
    );
  }

  const system = [
    RULES,
    LANGUAGE[locale],
    pet && `The person's pet: ${pet.species}${pet.ageMonths == null ? '' : `, ${pet.ageMonths} months old`}.`,
    knowledge && `Checked facts from Pranora. Use them when they fit the question:\n${knowledge.slice(0, MAX_KNOWLEDGE)}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  return [
    { role: 'system', content: system },
    ...turns.slice(-2 * MAX_TURNS),
    { role: 'user', content: hideContactDetails(text).slice(0, MAX_QUESTION) },
  ];
}

/** Makes the model's text safe to show. Null when nothing usable is left. */
export function cleanOfflineReply(raw: string, wasCut = false): string | null {
  let text = raw
    .replace(/<[^>\n]*>/g, '')
    .replace(/[*#`]+/g, '')
    .trim();
  // An answer that reached the length limit ends in the middle of a sentence
  if (wasCut) text = text.match(/^[\s\S]*[।.!?]/)?.[0] ?? '';
  return removeUnsafeAdvice(text) || null;
}
