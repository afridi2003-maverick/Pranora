import { z } from 'zod';
import { typedPhoneSchema } from './common.ts';

/** What people may change about their own account. */
export const AccountInputSchema = z.object({
  full_name: z.string().trim().min(2).max(100),
  /** Empty only for an account that never had a number. */
  phone: z.union([z.null(), typedPhoneSchema('Must be a valid Bangladeshi mobile number')]),
  district_id: z.number().int().positive().nullable(),
  sms_opt_in: z.boolean(),
  /** Address of a stored photo, or a new photo as a data URL. */
  avatar_url: z.string().regex(/^(https?:\/\/|data:image\/(jpeg|png|webp);)/).nullable(),
});
export type AccountInput = z.infer<typeof AccountInputSchema>;
