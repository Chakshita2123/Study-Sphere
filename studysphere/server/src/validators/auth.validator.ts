import { z } from 'zod';
import { isValidTimeZone } from '../config/env';

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Please enter a valid email address').toLowerCase(),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128)
    .regex(/[A-Za-z]/, 'Password must include at least one letter')
    .regex(/\d/, 'Password must include at least one number'),
  college: z.string().trim().max(120).optional().default(''),
  semester: z.string().trim().max(40).optional().default(''),
  timezone: z
    .string()
    .trim()
    .refine(isValidTimeZone, 'Invalid IANA timezone')
    .optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

export const googleAuthSchema = z.object({
  idToken: z.string().trim().min(20, 'Google ID token is required').max(4096),
  timezone: z
    .string()
    .trim()
    .refine(isValidTimeZone, 'Invalid IANA timezone')
    .optional(),
});

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80).optional(),
    college: z.string().trim().max(120).optional(),
    semester: z.string().trim().max(40).optional(),
    timezone: z
      .string()
      .trim()
      .refine(isValidTimeZone, 'Invalid IANA timezone')
      .optional(),
    defaultAttendanceTarget: z.coerce.number().min(1).max(100).optional(),
    dailyStudyTargetHours: z.coerce.number().min(0.5).max(16).optional(),
    onboardingCompleted: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one profile field to update',
  });

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type GoogleAuthInput = z.infer<typeof googleAuthSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
