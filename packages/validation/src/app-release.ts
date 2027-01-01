import { z } from 'zod';

const link = z
  .string()
  .trim()
  .refine((val) => val === '' || /^https:\/\/.+/i.test(val), 'bad_link')
  .optional()
  .nullable();

/** Where the app can be downloaded. Each link has its own switch for the landing page. */
export const APP_STORES = ['android', 'ios', 'apk'] as const;
export type AppStore = (typeof APP_STORES)[number];

export const appReleaseConfigSchema = z
  .object({
    version_label: z.string().trim().min(1, 'Version label is required').max(40),
    android_url: link,
    ios_url: link,
    apk_url: link,
    android_on: z.boolean(),
    ios_on: z.boolean(),
    apk_on: z.boolean(),
    release_note_en: z.string().trim().max(300).optional(),
    release_note_bn: z.string().trim().max(300).optional(),
  })
  .superRefine((value, ctx) => {
    for (const store of APP_STORES) {
      if (value[`${store}_on`] && !value[`${store}_url`]) {
        ctx.addIssue({ code: 'custom', path: [`${store}_url`], message: 'needs_link' });
      }
    }
  });

export type UpdateAppReleaseInput = z.infer<typeof appReleaseConfigSchema>;
