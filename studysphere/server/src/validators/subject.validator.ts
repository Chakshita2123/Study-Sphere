import mongoose from 'mongoose';
import { z } from 'zod';

export const objectIdSchema = z
  .string()
  .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid resource ID');

export const idParamsSchema = z.object({
  id: objectIdSchema,
});

export const createSubjectSchema = z.object({
  name: z.string().trim().min(1, 'Subject name is required').max(80),
  code: z.string().trim().min(1, 'Subject code is required').max(20).toUpperCase(),
  color: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/, 'Color must be a valid hex code')
    .optional()
    .default('#6366f1'),
  difficulty: z.coerce
    .number()
    .int()
    .min(1)
    .max(5)
    .optional()
    .default(3) as z.ZodType<1 | 2 | 3 | 4 | 5>,
  attendanceTarget: z.coerce.number().min(1).max(100).optional(),
  weeklyStudyTargetHours: z.coerce.number().min(0.5).max(40).optional().default(4),
});

export const updateSubjectSchema = z
  .object({
    name: z.string().trim().min(1).max(80).optional(),
    code: z.string().trim().min(1).max(20).toUpperCase().optional(),
    color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, 'Color must be a valid hex code').optional(),
    difficulty: z.coerce.number().int().min(1).max(5).optional() as z.ZodType<
      1 | 2 | 3 | 4 | 5 | undefined
    >,
    attendanceTarget: z.coerce.number().min(1).max(100).optional(),
    weeklyStudyTargetHours: z.coerce.number().min(0.5).max(40).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  });

export type CreateSubjectInput = z.infer<typeof createSubjectSchema>;
export type UpdateSubjectInput = z.infer<typeof updateSubjectSchema>;
