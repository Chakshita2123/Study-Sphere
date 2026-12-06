import { z } from 'zod';
import { objectIdSchema } from './subject.validator';

const dateKeySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');

export const createSessionSchema = z
  .object({
    subjectId: objectIdSchema.optional(),
    startedAt: z.coerce.date().optional(),
    durationMinutes: z.coerce
      .number()
      .int()
      .min(5, 'Minimum 5 minutes')
      .max(720, 'Maximum 720 minutes'),
    dateKey: dateKeySchema.optional(),
    source: z.enum(['manual', 'pomodoro']).optional().default('manual'),
    clientRoundId: z.string().trim().min(8).max(120).optional(),
    planId: objectIdSchema.optional(),
    planBlockId: z.string().trim().max(120).optional(),
    note: z.string().trim().max(200).optional(),
  })
  .refine((data) => data.source !== 'manual' || Boolean(data.subjectId), {
    message: 'Subject is required for manual study sessions',
    path: ['subjectId'],
  });

export const listSessionsQuerySchema = z.object({
  subjectId: objectIdSchema.optional(),
  source: z.enum(['manual', 'plan', 'pomodoro']).optional(),
  from: dateKeySchema.optional(),
  to: dateKeySchema.optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(15),
});

export const sessionAnalyticsQuerySchema = z.object({
  days: z.coerce.number().int().min(7).max(30).optional().default(7),
});

export const createInterruptionSchema = z.object({
  clientRoundId: z.string().trim().min(8).max(120),
  subjectId: objectIdSchema.optional(),
  elapsedMinutes: z.coerce.number().int().min(0).max(720),
  dateKey: dateKeySchema.optional(),
  reason: z.enum(['reset', 'skipped', 'cancelled']),
});

export type CreateSessionInput = z.infer<typeof createSessionSchema>;
export type ListSessionsQuery = z.infer<typeof listSessionsQuerySchema>;
export type SessionAnalyticsQuery = z.infer<typeof sessionAnalyticsQuerySchema>;
export type CreateInterruptionInput = z.infer<typeof createInterruptionSchema>;
