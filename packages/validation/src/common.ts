import { z } from 'zod';

/**
 * Bangladesh phone number format: +8801XXXXXXXXX
 */
export const bdPhoneRegex = /^\+8801[3-9]\d{8}$/;

/**
 * Normalizes Bangladeshi mobile numbers to E.164 format (+8801XXXXXXXXX).
 * Accepts: 01712345678, 8801712345678, +8801712345678, 008801712345678, with spaces/hyphens,
 * and the same in Bangla digits.
 */
export function normalizeBdPhoneInput(raw: string): string {
  const cleaned = raw
    .replace(/[০-৯]/g, (digit) => String(digit.charCodeAt(0) - 0x09e6))
    .replace(/[^\d+]/g, '');
  if (cleaned.startsWith('008801')) {
    return `+${cleaned.slice(2)}`;
  }
  if (cleaned.startsWith('+8801')) {
    return cleaned;
  }
  if (cleaned.startsWith('8801')) {
    return `+${cleaned}`;
  }
  if (cleaned.startsWith('01')) {
    return `+88${cleaned}`;
  }
  return cleaned;
}

/** Accepts a number the way people type it (01712345678) and returns +8801712345678. */
export const typedPhoneSchema = (message: string) =>
  z.string().transform(normalizeBdPhoneInput).pipe(z.string().regex(bdPhoneRegex, message));

export const phoneSchema = z
  .string()
  .trim()
  .regex(bdPhoneRegex, {
    message: 'Must be a valid Bangladeshi mobile number (+8801XXXXXXXXX)',
  });

export const emailSchema = z.string().trim().email({
  message: 'Must be a valid email address',
});

/** Where an uploaded paper is kept in the private `documents` bucket. */
export const documentPathSchema = z.string().regex(/^[0-9a-f-]{36}\/[^/]+$/);

export const coordinateSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const paginationSchema = z.object({
  limit: z.number().int().min(1).max(100).default(20),
  offset: z.number().int().min(0).default(0),
});

