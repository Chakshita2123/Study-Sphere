import { z } from 'zod';
import { objectIdSchema } from './subject.validator';

export const aiExplainBodySchema = z.object({
  subjectId: objectIdSchema.optional(),
  topic: z.string().trim().min(2, 'Enter a topic to explain').max(200),
  level: z
    .enum(['simple', 'detailed', 'beginner', 'intermediate', 'exam_prep'])
    .optional()
    .default('simple'),
});

export const aiSummarizeBodySchema = z.object({
  subjectId: objectIdSchema.optional(),
  text: z
    .string()
    .trim()
    .min(40, 'Paste at least 40 characters of study text to summarize')
    .max(15000, 'Text exceeds 15,000 character limit'),
  style: z.enum(['short', 'bullets', 'exam-notes']).optional(),
  format: z.enum(['bullets', 'cornell', 'quick_revision']).optional(),
});

export const aiQuizBodySchema = z
  .object({
    subjectId: objectIdSchema.optional(),
    topic: z.string().trim().max(200).optional(),
    count: z.coerce
      .number()
      .int()
      .min(3, 'Minimum 3 questions')
      .max(10, 'Maximum 10 questions')
      .optional(),
    difficulty: z.enum(['easy', 'medium', 'hard']).optional().default('medium'),
    mcqCount: z.coerce.number().int().min(1).max(10).optional(),
    shortAnswerCount: z.coerce.number().int().min(1).max(6).optional(),
  })
  .refine(
    (data) => Boolean(data.subjectId || (data.topic && data.topic.trim().length >= 2)),
    {
      message: 'Select a subject or enter a topic (at least 2 characters)',
      path: ['topic'],
    },
  );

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
