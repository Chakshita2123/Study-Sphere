import dotenv from 'dotenv';
import { z } from 'zod';
import { resolveClientOrigins } from './cors';

dotenv.config();

const isValidTimeZone = (tz: string): boolean => {
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(5000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  JWT_EXPIRES_IN: z.string().min(1).default('7d'),
  GEMINI_API_KEY: z.string().optional().default(''),
  GEMINI_MODEL: z.string().min(1, 'GEMINI_MODEL is required'),
  GOOGLE_CLIENT_ID: z.string().optional().default(''),
  CLIENT_URL: z.string().optional(),
  DEFAULT_TIMEZONE: z
    .string()
    .default('Asia/Kolkata')
    .refine(isValidTimeZone, 'DEFAULT_TIMEZONE must be a valid IANA timezone'),
  PLANNER_END_OF_DAY: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'PLANNER_END_OF_DAY must be HH:mm')
    .default('23:00'),
  SERVE_CLIENT: z.enum(['auto', 'true', 'false']).default('auto'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  throw new Error('Environment validation failed. Check server/.env against server/.env.example.');
}

const allowedOrigins = resolveClientOrigins(parsed.data.CLIENT_URL, parsed.data.NODE_ENV);

export const env = {
  ...parsed.data,
  CLIENT_URL: allowedOrigins.join(','),
  ALLOWED_ORIGINS: allowedOrigins,
};
export { isValidTimeZone };
