import { z } from 'zod';

export const AppReleaseStatusSchema = z.enum(['in_progress', 'public']);
export type AppReleaseStatus = z.infer<typeof AppReleaseStatusSchema>;

const optionalHttpUrl = z
  .string()
  .trim()
  .refine(
    (val) => val === '' || /^https?:\/\/.+/i.test(val),
    'Must be a valid http(s) URL'
  )
  .optional()
  .nullable();

export const appReleaseConfigSchema = z.object({
  status: AppReleaseStatusSchema,
  version_label: z.string().trim().min(1, 'Version label is required').max(40),
  android_url: optionalHttpUrl,
  ios_url: optionalHttpUrl,
  apk_url: optionalHttpUrl,
  release_note_en: z.string().trim().max(300).optional(),
  release_note_bn: z.string().trim().max(300).optional(),
});

export type UpdateAppReleaseInput = z.infer<typeof appReleaseConfigSchema>;
