import { z } from 'zod';
import { objectIdSchema } from './subject.validator';

const timeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be in HH:mm format');

export const createTimetableSlotSchema = z
  .object({
    subjectId: objectIdSchema,
    dayOfWeek: z.coerce.number().int().min(0).max(6) as z.ZodType<0 | 1 | 2 | 3 | 4 | 5 | 6>,
    startTime: timeSchema,
    endTime: timeSchema,
    room: z.string().trim().max(60).optional(),
    type: z.enum(['lecture', 'lab', 'tutorial']).optional().default('lecture'),
  })
  .refine((data) => data.endTime > data.startTime, {
    message: 'End time must be after start time',
    path: ['endTime'],
  });

export const updateTimetableSlotSchema = z
  .object({
    subjectId: objectIdSchema.optional(),
    dayOfWeek: z.coerce.number().int().min(0).max(6).optional() as z.ZodType<
      0 | 1 | 2 | 3 | 4 | 5 | 6 | undefined
    >,
    startTime: timeSchema.optional(),
    endTime: timeSchema.optional(),
    room: z.string().trim().max(60).optional(),
    type: z.enum(['lecture', 'lab', 'tutorial']).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  });

export const listTimetableQuerySchema = z.object({
  dayOfWeek: z.coerce.number().int().min(0).max(6).optional(),
});

export type CreateTimetableSlotInput = z.infer<typeof createTimetableSlotSchema>;
export type UpdateTimetableSlotInput = z.infer<typeof updateTimetableSlotSchema>;
export type ListTimetableQuery = z.infer<typeof listTimetableQuerySchema>;
