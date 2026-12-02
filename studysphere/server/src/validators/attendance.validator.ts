import { z } from 'zod';
import { objectIdSchema } from './subject.validator';

const dateKeySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');

export const createAttendanceSchema = z.object({
  subjectId: objectIdSchema,
  dateKey: dateKeySchema.optional(),
  slot: z.string().trim().min(1).max(30).optional().default('1'),
  status: z.enum(['present', 'absent', 'cancelled']),
  note: z.string().trim().max(200).optional(),
});

export const updateAttendanceSchema = z
  .object({
    status: z.enum(['present', 'absent', 'cancelled']).optional(),
    slot: z.string().trim().min(1).max(30).optional(),
    note: z.string().trim().max(200).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  });

export const listAttendanceQuerySchema = z.object({
  subjectId: objectIdSchema.optional(),
  status: z.enum(['present', 'absent', 'cancelled']).optional(),
  from: dateKeySchema.optional(),
  to: dateKeySchema.optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

export type CreateAttendanceInput = z.infer<typeof createAttendanceSchema>;
export type UpdateAttendanceInput = z.infer<typeof updateAttendanceSchema>;
export type ListAttendanceQuery = z.infer<typeof listAttendanceQuerySchema>;
