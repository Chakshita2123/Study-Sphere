import { z } from 'zod';
import { objectIdSchema } from './subject.validator';

const optionalObjectId = z.preprocess(
  (val) => (typeof val === 'string' && val.trim() === '' ? undefined : val),
  objectIdSchema.optional(),
);

export const aiExplainBodySchema = z.object({
  subjectId: optionalObjectId,
  topic: z.string().trim().max(200).optional(),
  instruction: z.string().trim().max(300).optional(),
  level: z
    .enum(['simple', 'detailed', 'beginner', 'intermediate', 'exam_prep'])
    .optional()
    .default('simple'),
});

export const aiSummarizeBodySchema = z.object({
  subjectId: optionalObjectId,
  text: z
    .string()
    .trim()
    .max(15000, 'Text exceeds 15,000 character limit')
    .optional(),
  instruction: z.string().trim().max(300).optional(),
  style: z.enum(['short', 'bullets', 'exam-notes']).optional(),
  format: z.enum(['bullets', 'cornell', 'quick_revision']).optional(),
});

export const aiQuizBodySchema = z.object({
  subjectId: optionalObjectId,
  topic: z.string().trim().max(200).optional(),
  instruction: z.string().trim().max(300).optional(),
  count: z.coerce
    .number()
    .int()
    .min(3, 'Minimum 3 questions')
    .max(10, 'Maximum 10 questions')
    .optional(),
  difficulty: z.enum(['easy', 'medium', 'hard']).optional().default('medium'),
  mcqCount: z.coerce.number().int().min(1).max(10).optional(),
  shortAnswerCount: z.coerce.number().int().min(1).max(6).optional(),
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
        modelAnswer: z.string().trim().min(5),
        keyPoints: z.array(z.string().trim().min(2)).min(1).max(6).optional().default([]),
      }),
    )
    .min(1),
});

export type AiExplainBody = z.infer<typeof aiExplainBodySchema>;
export type AiSummarizeBody = z.infer<typeof aiSummarizeBodySchema>;
export type AiQuizBody = z.infer<typeof aiQuizBodySchema>;
export type AiQuizParsedOutput = z.infer<typeof aiQuizOutputSchema>;
