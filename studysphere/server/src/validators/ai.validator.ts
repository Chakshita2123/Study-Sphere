import { z } from 'zod';
import { objectIdSchema } from './subject.validator';

export const aiExplainBodySchema = z.object({
  subjectId: objectIdSchema.optional(),
  topic: z.string().trim().min(2, 'Enter a topic to explain').max(200),
  level: z.enum(['beginner', 'intermediate', 'exam_prep']).optional().default('intermediate'),
});

export const aiSummarizeBodySchema = z.object({
  subjectId: objectIdSchema.optional(),
  text: z
    .string()
    .trim()
    .min(40, 'Paste at least 40 characters of study text to summarize')
    .max(15000, 'Text exceeds 15,000 character limit'),
  format: z.enum(['bullets', 'cornell', 'quick_revision']).optional().default('bullets'),
});

export const aiQuizBodySchema = z.object({
  subjectId: objectIdSchema,
  topic: z.string().trim().max(200).optional(),
  mcqCount: z.coerce.number().int().min(1).max(10).optional().default(4),
  shortAnswerCount: z.coerce.number().int().min(1).max(6).optional().default(2),
});

export const aiExplainOutputSchema = z.object({
  explanation: z.string().trim().min(10),
  keyPoints: z.array(z.string().trim().min(2)).min(2).max(8),
  example: z.string().trim().optional(),
  commonMistake: z.string().trim().optional(),
});

export const aiSummarizeOutputSchema = z.object({
  summary: z.string().trim().min(10),
  keyTakeaways: z.array(z.string().trim().min(2)).min(2).max(10),
  termsToRemember: z
    .array(
      z.object({
        term: z.string().trim().min(1),
        definition: z.string().trim().min(2),
      }),
    )
    .max(10)
    .default([]),
});

export const aiQuizOutputSchema = z.object({
  mcqs: z
    .array(
      z.object({
        id: z.string().trim().min(1),
        question: z.string().trim().min(5),
        options: z.array(z.string().trim().min(1)).length(4),
        correctIndex: z.number().int().min(0).max(3),
        explanation: z.string().trim().min(4),
      }),
    )
    .min(1),
  shortAnswers: z
    .array(
      z.object({
        id: z.string().trim().min(1),
        question: z.string().trim().min(5),
        sampleAnswer: z.string().trim().min(5),
        keyPoints: z.array(z.string().trim().min(2)).min(1).max(6),
      }),
    )
    .min(1),
});

export type AiExplainBody = z.infer<typeof aiExplainBodySchema>;
export type AiSummarizeBody = z.infer<typeof aiSummarizeBodySchema>;
export type AiQuizBody = z.infer<typeof aiQuizBodySchema>;
