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

const bdPhoneInputSchema = z.string().trim().transform(normalizeBdPhoneInput).pipe(phoneSchema);

/** Login needs the phone and password chosen at sign up; there is no other way in. */
export const loginSchema = z.object({
  phone: bdPhoneInputSchema,
  password: z.string().min(1, { message: 'Password is required' }).max(128),
  locale: z.enum(['bn', 'en']).default('bn'),
});

/** The password is sent with the code so only the person who signed up can activate the account. */
export const verifySignUpOtpSchema = z.object({
  phone: bdPhoneInputSchema,
  code: z.string().regex(/^\d{6}$/, { message: 'OTP must be 6 digits' }),
  password: z.string().min(1).max(128),
  fullName: z.string().trim().max(100).optional(),
  email: emailSchema.optional(),
  locale: z.enum(['bn', 'en']).default('bn'),
});

export const resendSignUpOtpSchema = z.object({
  phone: bdPhoneInputSchema,
  locale: z.enum(['bn', 'en']).default('bn'),
});

export type SignUpInput = z.input<typeof signUpSchema>;
export type ValidatedSignUpInput = z.output<typeof signUpSchema>;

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

