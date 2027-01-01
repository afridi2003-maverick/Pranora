import { z } from 'zod';
import { phoneSchema, emailSchema, normalizeBdPhoneInput } from './common.ts';

export { normalizeBdPhoneInput };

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
    /** Only a 'consumer' becomes a pet owner. Left out, the account is one too. */
    accountType: z.enum(['consumer', 'doctor', 'rescuer', 'vendor', 'provider', 'shelter']).optional(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

/** An account a super admin makes for someone else, who then logs in with this email and password. */
export const createAdminSchema = z.object({
  fullName: z.string().trim().max(100).default(''),
  email: emailSchema.transform((val) => val.toLowerCase()),
  password: passwordSchema,
  role: z.enum(['admin', 'superadmin']),
});

const bdPhoneInputSchema = z.string().trim().transform(normalizeBdPhoneInput).pipe(phoneSchema);

/** Login needs the phone and password chosen at sign up; there is no other way in. */
export const loginSchema = z.object({
  phone: bdPhoneInputSchema,
  password: z.string().min(1, { message: 'Password is required' }).max(128),
  locale: z.enum(['bn', 'en']).default('bn'),
});

/** Adds the login number to an account that has none. */
export const addLoginPhoneSchema = z.object({
  phone: bdPhoneInputSchema,
  locale: z.enum(['bn', 'en']).default('bn'),
});

/** Supabase makes these codes. Its "Email OTP length" setting allows 6 to 10 digits. */
export const AUTH_CODE_MAX_LENGTH = 10;
export const authCodeSchema = z.string().regex(/^\d{6,10}$/, { message: 'Enter the whole code' });

/** The password is sent with the code so only the person who signed up can activate the account. */
export const verifySignUpOtpSchema = z.object({
  phone: bdPhoneInputSchema,
  code: authCodeSchema,
  password: z.string().min(1).max(128),
  fullName: z.string().trim().max(100).optional(),
  email: emailSchema.transform((val) => val.toLowerCase()).optional(),
  locale: z.enum(['bn', 'en']).default('bn'),
});

export const resendSignUpOtpSchema = z.object({
  phone: bdPhoneInputSchema,
  email: emailSchema.transform((val) => val.toLowerCase()).optional(),
  password: z.string().min(1).max(128),
  locale: z.enum(['bn', 'en']).default('bn'),
});

/** The phone or the email of the account. */
export const forgotPasswordSchema = z.object({
  identifier: z.union([z.string().trim().pipe(emailSchema).transform((val) => val.toLowerCase()), bdPhoneInputSchema]),
  locale: z.enum(['bn', 'en']).default('bn'),
});

export type SignUpInput = z.input<typeof signUpSchema>;
export type ValidatedSignUpInput = z.output<typeof signUpSchema>;

export const sendPhoneOtpSchema = z.object({
  phone: phoneSchema,
});

export const verifyPhoneOtpSchema = z.object({
  phone: phoneSchema,
  token: authCodeSchema,
});

export const sendEmailOtpSchema = z.object({
  email: emailSchema,
});

export const verifyEmailOtpSchema = z.object({
  email: emailSchema,
  token: authCodeSchema,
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
  'superadmin',
]);

/** A BVC, NID, registration or trade licence number. */
export const licenceNumberSchema = z.string().trim().min(3).max(40);

export const requestRoleSchema = z.object({
  role: userRoleEnum.refine((r) => r !== 'owner' && r !== 'admin' && r !== 'superadmin', {
    message: 'Cannot request owner or admin role directly',
  }),
  document_urls: z.array(z.string().url()).optional(),
  notes: z.string().max(500).optional(),
});

