import { z } from 'zod';
import { objectIdSchema } from './subject.validator';

export const createAssignmentSchema = z.object({
  subjectId: objectIdSchema,
  title: z.string().trim().min(1, 'Title is required').max(160),
  description: z.string().trim().max(1000).optional(),
  dueDate: z.coerce.date({ invalid_type_error: 'Valid due date is required' }),
  priority: z.enum(['low', 'medium', 'high']).optional().default('medium'),
  status: z.enum(['todo', 'in_progress', 'completed']).optional().default('todo'),
  estimatedHours: z.coerce.number().min(0.25).max(100).optional().default(1),
});

export const updateAssignmentSchema = z
  .object({
    subjectId: objectIdSchema.optional(),
    title: z.string().trim().min(1).max(160).optional(),
    description: z.string().trim().max(1000).optional(),
    dueDate: z.coerce.date({ invalid_type_error: 'Valid due date is required' }).optional(),
    priority: z.enum(['low', 'medium', 'high']).optional(),
    status: z.enum(['todo', 'in_progress', 'completed']).optional(),
    estimatedHours: z.coerce.number().min(0.25).max(100).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide at least one field to update',
  });

export const listAssignmentsQuerySchema = z.object({
  subjectId: objectIdSchema.optional(),
  status: z.enum(['todo', 'in_progress', 'completed']).optional(),
  priority: z.enum(['low', 'medium', 'high']).optional(),
  overdue: z.enum(['true', 'false']).optional(),
  q: z.string().trim().max(100).optional(),
  sortBy: z.enum(['dueDate', 'priority', 'createdAt']).optional().default('dueDate'),
  sortOrder: z.enum(['asc', 'desc']).optional().default('asc'),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

export type CreateAssignmentInput = z.infer<typeof createAssignmentSchema>;
export type UpdateAssignmentInput = z.infer<typeof updateAssignmentSchema>;
export type ListAssignmentsQuery = z.infer<typeof listAssignmentsQuerySchema>;
