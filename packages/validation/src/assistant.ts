import { z } from 'zod';

const MAX_TEXT = 1500;

/** What the chat sends to /api/assistant. */
export const AssistantRequestSchema = z.object({
  text: z.string().trim().min(1).max(MAX_TEXT),
  locale: z.enum(['bn', 'en']),
  /** A JPEG as base64, without the "data:" part. The browser shrinks it first. */
  photo: z
    .string()
    .max(3_000_000)
    .regex(/^\/9j\/[A-Za-z0-9+/]+={0,2}$/)
    .nullish(),
  /** False when the photo was already sent earlier in this chat. */
  photoIsNew: z.boolean().default(true),
  /** Only when the owner allows it. Never a name, phone number or address. */
  pet: z
    .object({
      species: z.string().max(40),
      ageMonths: z.number().int().min(0).max(1200).nullish(),
    })
    .nullish(),
  history: z
    .array(z.object({ role: z.enum(['user', 'assistant']), text: z.string().min(1).max(MAX_TEXT) }))
    .max(8)
    .default([]),
});
export type AssistantRequest = z.infer<typeof AssistantRequestSchema>;

/** A spoken question: at most 30 seconds as M4A in base64. */
export const SpokenQuestionSchema = z.object({
  locale: z.enum(['bn', 'en']),
  sound: z
    .string()
    .min(100)
    .max(600_000)
    .regex(/^[A-Za-z0-9+/]+={0,2}$/),
});
