import { z } from 'zod';
import { objectIdSchema } from './subject.validator';

export const generatePlanSchema = z.object({
  availableHours: z.coerce.number().min(0.5, 'Minimum 0.5 hours').max(16, 'Maximum 16 hours'),
  mood: z.enum(['energetic', 'normal', 'tired']).optional().default('normal'),
  note: z.string().trim().max(400).optional(),
  userNote: z.string().trim().max(400).optional(),
  startTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Start time must be HH:mm')
    .optional(),
});

export const replanSchema = z.object({
  availableHours: z.coerce.number().min(0.5).max(16).optional(),
  mood: z.enum(['energetic', 'normal', 'tired']).optional(),
  note: z.string().trim().max(400).optional(),
  userNote: z.string().trim().max(400).optional(),
});

export const updateBlockStatusSchema = z.object({
  status: z.enum(['pending', 'done', 'missed']),
});

export const planBlockParamsSchema = z.object({
  id: objectIdSchema,
  blockId: z.string().min(1),
});

export const listPlansQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(10),
});

export const geminiAdjustmentOperationSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('swap'),
    blockIdA: z.string().min(1),
    blockIdB: z.string().min(1),
  }),
  z.object({
    type: z.literal('shorten'),
    blockId: z.string().min(1),
    durationMinutes: z.number().int().min(25).max(90),
  }),
]);

export const geminiPlanAdjustmentSchema = z.object({
  summary: z.string().trim().min(5).max(550),
  rationales: z.array(
    z.object({
      blockId: z.string().min(1),
      reason: z.string().trim().min(4).max(380),
    }),
  ),
  adjustments: z.array(z.unknown()).max(10).optional().default([]),
});

export type GeneratePlanInput = z.infer<typeof generatePlanSchema>;
export type ReplanInput = z.infer<typeof replanSchema>;
export type UpdateBlockStatusInput = z.infer<typeof updateBlockStatusSchema>;
export type ListPlansQuery = z.infer<typeof listPlansQuerySchema>;
export type GeminiAdjustmentOperation = z.infer<typeof geminiAdjustmentOperationSchema>;
export type GeminiPlanAdjustment = z.infer<typeof geminiPlanAdjustmentSchema>;
