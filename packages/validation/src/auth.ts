import { z } from 'zod';
import { phoneSchema, emailSchema } from './common.ts';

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

export const passwordSchema = z
  .string()
  .min(8, { message: 'Password must be at least 8 characters' })
  .max(128, { message: 'Password must be under 128 characters' })
  .regex(/[A-Za-z]/, { message: 'Password must contain at least one letter' })
  .regex(/[0-9]/, { message: 'Password must contain at least one number' });

export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(100),
  email: emailSchema,
  phone: phoneSchema.optional().or(z.literal('')),
  password: passwordSchema,
});

export const loginPasswordSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required').max(128),
});

export const forgotPasswordSchema = z.object({
  email: emailSchema,
  locale: z.enum(['bn', 'en']).default('bn'),
});

export const resetPasswordSchema = z.object({
  email: emailSchema,
  code: z.string().trim().regex(/^\d{6}$/, 'Reset code must be 6 digits'),
  newPassword: passwordSchema,
});

