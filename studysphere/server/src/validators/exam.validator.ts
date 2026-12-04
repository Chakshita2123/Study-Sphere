import { z } from 'zod';
import { objectIdSchema } from './subject.validator';

const optionalTimeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Start time must be in HH:mm format');

export const createExamSchema = z.object({
  subjectId: objectIdSchema,
  title: z.string().trim().min(1, 'Exam title is required').max(120),
  date: z.coerce.date({ invalid_type_error: 'Valid exam date is required' }),
  startTime: optionalTimeSchema.optional(),
  type: z.enum(['quiz', 'midsem', 'endsem']),
  weightage: z.coerce.number().min(0).max(100).optional(),
});

export const updateExamSchema = z
  .object({
    subjectId: objectIdSchema.optional(),
    title: z.string().trim().min(1).max(120).optional(),
    date: z.coerce.date({ invalid_type_error: 'Valid exam date is required' }).optional(),
    startTime: optionalTimeSchema.optional(),
    type: z.enum(['quiz', 'midsem', 'endsem']).optional(),
    weightage: z.coerce.number().min(0).max(100).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  });

export const listExamsQuerySchema = z.object({
  subjectId: objectIdSchema.optional(),
  type: z.enum(['quiz', 'midsem', 'endsem']).optional(),
  upcoming: z.enum(['true', 'false']).optional(),
});

export type CreateExamInput = z.infer<typeof createExamSchema>;
export type UpdateExamInput = z.infer<typeof updateExamSchema>;
export type ListExamsQuery = z.infer<typeof listExamsQuerySchema>;
