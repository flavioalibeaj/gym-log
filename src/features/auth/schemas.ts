import { z } from 'zod';

export const emailSchema = z.string().trim().min(1, 'Email is required.').email('Enter a valid email address.');

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters.')
  .max(72, 'Password must be 72 characters or fewer.')
  .regex(/[A-Za-z]/, 'Password must include a letter.')
  .regex(/[0-9]/, 'Password must include a number.');

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required.'),
});

export const registrationSchema = z
  .object({
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string().min(1, 'Confirm your password.'),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string().min(1, 'Confirm your password.'),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export const otpCodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'Enter the 6-digit code from the email.');

export const verifyCodeSchema = z.object({
  code: otpCodeSchema,
});

export const codeTypeSchema = z.enum(['signup', 'recovery']);

/** Route params for the verify-code screen. They come from the URL, so treat them as untrusted. */
export const verifyCodeParamsSchema = z.object({
  email: emailSchema,
  type: codeTypeSchema,
  sent: z.literal('1').optional(),
});

export type LoginValues = z.infer<typeof loginSchema>;
export type RegistrationValues = z.infer<typeof registrationSchema>;
export type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;
export type VerifyCodeValues = z.infer<typeof verifyCodeSchema>;
export type CodeType = z.infer<typeof codeTypeSchema>;
export type VerifyCodeParams = z.infer<typeof verifyCodeParamsSchema>;
