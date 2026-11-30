import { z } from 'zod';

import { emailSchema, otpCodeSchema, passwordSchema } from '@/features/auth/schemas';

const currentPasswordSchema = z.string().min(1, 'Enter your current password.');

export const changePasswordSchema = z
  .object({
    currentPassword: currentPasswordSchema,
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1, 'Confirm your new password.'),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  })
  .refine((values) => values.newPassword !== values.currentPassword, {
    message: 'Choose a password that is different from your current one.',
    path: ['newPassword'],
  });

export const changeEmailSchema = z.object({
  newEmail: emailSchema,
  password: currentPasswordSchema,
});

export const emailChangeCodeSchema = z.object({
  code: otpCodeSchema,
});

/** Also checked by the delete-account Edge Function (supabase/functions/delete-account). */
export const deleteAccountSchema = z.object({
  password: z.string().min(1, 'Enter your password.').max(72, 'Enter your password.'),
});

export type ChangePasswordValues = z.infer<typeof changePasswordSchema>;
export type ChangeEmailValues = z.infer<typeof changeEmailSchema>;
export type EmailChangeCodeValues = z.infer<typeof emailChangeCodeSchema>;
export type DeleteAccountValues = z.infer<typeof deleteAccountSchema>;
