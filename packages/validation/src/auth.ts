import { z } from 'zod';
import { phoneSchema, emailSchema } from './common.ts';

/**
 * Normalizes Bangladeshi mobile numbers to E.164 format (+8801XXXXXXXXX).
 * Accepts: 01712345678, 8801712345678, +8801712345678, 008801712345678, with spaces/hyphens.
 */
export function normalizeBdPhoneInput(raw: string): string {
  const cleaned = raw.replace(/[\s\-()]/g, '').replace(/[^\d+]/g, '');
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

export const passwordSchema = z
  .string()
  .min(8, { message: 'Password must be at least 8 characters long' })
  .max(128, { message: 'Password must be 128 characters or fewer' })
  .regex(/[A-Za-z]/, { message: 'Password must contain at least one letter' })
  .regex(/\d/, { message: 'Password must contain at least one number' });

export const signUpSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, { message: 'Full name must be at least 2 characters' })
      .max(100, { message: 'Full name must be 100 characters or fewer' }),
    phone: z
      .string()
      .trim()
      .min(1, { message: 'Phone number is required' })
      .transform(normalizeBdPhoneInput)
      .pipe(phoneSchema),
    email: emailSchema.transform((val) => val.toLowerCase()),
    password: passwordSchema,
    confirmPassword: z.string().min(1, { message: 'Please confirm your password' }),
    locale: z.enum(['bn', 'en']).default('bn'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

export type SignUpInput = z.input<typeof signUpSchema>;
export type ValidatedSignUpInput = z.output<typeof signUpSchema>;

export const sendPhoneOtpSchema = z.object({
  phone: phoneSchema,
});

export const verifyPhoneOtpSchema = z.object({
  phone: phoneSchema,
  token: z.string().length(6, { message: 'OTP must be 6 digits' }),
});

export const sendEmailOtpSchema = z.object({
  email: emailSchema,
});

export const verifyEmailOtpSchema = z.object({
  email: emailSchema,
  token: z.string().length(6, { message: 'OTP must be 6 digits' }),
});

export const emailVerificationPurposeEnum = z.enum([
  'account_email',
  'provider_email',
  'shelter_email',
]);

export const requestEmailVerificationSchema = z
  .object({
    email: emailSchema,
    purpose: emailVerificationPurposeEnum.default('account_email'),
    providerId: z.string().uuid().nullish(),
    locale: z.enum(['bn', 'en']).default('bn'),
  })
  .refine(
    (data) =>
      data.purpose === 'account_email' || Boolean(data.providerId),
    {
      path: ['providerId'],
      message: 'providerId is required for provider or shelter email verification',
    }
  );

export const confirmEmailVerificationSchema = z
  .object({
    email: emailSchema.optional(),
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/, { message: 'Verification code must be 6 digits' })
      .optional(),
    token: z.string().trim().min(32).optional(),
    purpose: emailVerificationPurposeEnum.default('account_email'),
  })
  .refine(
    (data) => Boolean(data.token) || (Boolean(data.email) && Boolean(data.code)),
    {
      message: 'Provide either a verification token or both email and 6-digit code',
    }
  );

export const userRoleEnum = z.enum([
  'owner',
  'rescuer',
  'shelter',
  'adoption_lister',
  'vet',
  'provider',
  'admin',
]);

export const requestRoleSchema = z.object({
  role: userRoleEnum.refine((r) => r !== 'owner' && r !== 'admin', {
    message: 'Cannot request owner or admin role directly',
  }),
  document_urls: z.array(z.string().url()).optional(),
  notes: z.string().max(500).optional(),
});

