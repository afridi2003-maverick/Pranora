import { z } from 'zod';

const optionalText = (max: number) => z.string().trim().max(max).nullable();

/** What a vet fills in about themself. The limits match save_my_vet_profile in the database. */
export const VetProfileInputSchema = z
  .object({
    /** Used only while the profile has no Bangla name yet. */
    full_name_bn: optionalText(120),
    degrees: optionalText(200),
    specialization: optionalText(200),
    experience_years: z.number().int().min(0).max(70).nullable(),
    consultation_fee: z.number().min(0).max(100_000).multipleOf(0.01).nullable(),
    online_consult: z.boolean(),
    /** Address of a stored photo, or a new photo as a data URL. */
    photo_url: z.string().regex(/^(https?:\/\/|data:image\/(jpeg|png|webp);)/).nullable(),
  })
  .refine((v) => !v.online_consult || (v.consultation_fee ?? 0) > 0, {
    message: 'Online visits need a fee',
    path: ['consultation_fee'],
  });
export type VetProfileInput = z.infer<typeof VetProfileInputSchema>;
