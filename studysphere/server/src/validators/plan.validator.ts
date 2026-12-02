import { z } from 'zod';
import { objectIdSchema } from './subject.validator';

export const generatePlanSchema = z.object({
  availableHours: z.coerce.number().min(0.5, 'Minimum 0.5 hours').max(16, 'Maximum 16 hours'),
  userNote: z.string().trim().max(400).optional(),
  startTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Start time must be HH:mm')
    .optional(),
});

export const replanSchema = z.object({
  availableHours: z.coerce.number().min(0.5).max(16).optional(),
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

export const geminiPlanAdjustmentSchema = z.object({
  summary: z.string().trim().min(5).max(550),
  blocks: z.array(
    z.object({
      blockId: z.string().min(1),
      title: z.string().trim().min(2).max(180),
      reason: z.string().trim().min(4).max(380),
      order: z.number().int().min(0).optional(),
    }),
  ),
});

export type GeneratePlanInput = z.infer<typeof generatePlanSchema>;
export type ReplanInput = z.infer<typeof replanSchema>;
export type UpdateBlockStatusInput = z.infer<typeof updateBlockStatusSchema>;
export type ListPlansQuery = z.infer<typeof listPlansQuerySchema>;
export type GeminiPlanAdjustment = z.infer<typeof geminiPlanAdjustmentSchema>;
