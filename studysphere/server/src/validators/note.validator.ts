import { z } from 'zod';
import { objectIdSchema } from './subject.validator';

export const uploadNoteMetadataSchema = z.object({
  subjectId: objectIdSchema,
  title: z.string().trim().min(1, 'Title is required').max(160),
  tags: z
    .string()
    .trim()
    .max(300)
    .optional()
    .default('')
    .transform((raw) => {
      if (!raw) return [];
      const unique = new Set(
        raw
          .split(',')
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean),
      );
      return Array.from(unique).slice(0, 10);
    }),
});

export const listNotesQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
  subjectId: objectIdSchema.optional(),
  tag: z.string().trim().max(40).optional(),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(12),
});

export type UploadNoteMetadataInput = z.infer<typeof uploadNoteMetadataSchema>;
export type ListNotesQuery = z.infer<typeof listNotesQuerySchema>;
