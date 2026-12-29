import { z } from 'zod';
import { typedPhoneSchema } from './common.ts';

/** What the owner may change on their clinic's page. */
export const ClinicContactSchema = z.object({
  phone: typedPhoneSchema('Must be a valid Bangladeshi phone number'),
  address_en: z.string().trim().min(5).max(300),
  address_bn: z.string().trim().max(300).nullable(),
  is_24h: z.boolean(),
  has_emergency: z.boolean(),
  offers_home_visit: z.boolean(),
});
export type ClinicContactInput = z.infer<typeof ClinicContactSchema>;

export const ClinicServiceInputSchema = z.object({
  serviceId: z.number().int().positive(),
  price: z.number().min(0).max(1_000_000).multipleOf(0.01),
  durationMin: z.number().int().min(5).max(600).nullable(),
  isActive: z.boolean(),
});
export type ClinicServiceInput = z.infer<typeof ClinicServiceInputSchema>;

/** One opening period. A clinic that closes at noon has two on the same day. */
export interface OpeningPeriod {
  /** Empty for a period that is not saved yet. */
  id: string | null;
  weekday: number;
  /** HH:MM */
  openTime: string;
  closeTime: string;
  isOpen: boolean;
}

/** The weekday of the first period that ends before it starts, or null when all are right. */
export function wrongOpeningDay(periods: OpeningPeriod[]): number | null {
  const time = /^([01]\d|2[0-3]):[0-5]\d$/;
  const wrong = periods.find(
    (p) =>
      p.isOpen &&
      !(time.test(p.openTime) && time.test(p.closeTime) && p.openTime < p.closeTime)
  );
  return wrong ? wrong.weekday : null;
}
