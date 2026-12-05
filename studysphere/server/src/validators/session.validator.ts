import { z } from 'zod';
import { objectIdSchema } from './subject.validator';

const dateKeySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');

export const createSessionSchema = z.object({
  subjectId: objectIdSchema,
  startedAt: z.coerce.date().optional(),
  durationMinutes: z.coerce
    .number()
    .int()
    .min(5, 'Minimum 5 minutes')
    .max(720, 'Maximum 720 minutes'),
  dateKey: dateKeySchema.optional(),
  note: z.string().trim().max(200).optional(),
});

export const listSessionsQuerySchema = z.object({
  subjectId: objectIdSchema.optional(),
  source: z.enum(['manual', 'plan']).optional(),
  from: dateKeySchema.optional(),
  to: dateKeySchema.optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(15),
});

export const sessionAnalyticsQuerySchema = z.object({
  days: z.coerce.number().int().min(7).max(30).optional().default(7),
});

export type CreateSessionInput = z.infer<typeof createSessionSchema>;
export type ListSessionsQuery = z.infer<typeof listSessionsQuerySchema>;
export type SessionAnalyticsQuery = z.infer<typeof sessionAnalyticsQuerySchema>;
