import type {
  AiExplainResult,
  AiQuizResult,
  AiSummarizeResult,
} from '@shared/types/domain';
import type { z } from 'zod';
import { getGeminiClient, getGeminiModelName } from '../config/gemini';
import { SubjectModel } from '../models/Subject';
import { ApiError } from '../utils/ApiError';
import {
  aiExplainOutputSchema,
  aiQuizOutputSchema,
  aiSummarizeOutputSchema,
  type AiExplainBody,
  type AiQuizBody,
  type AiSummarizeBody,
} from '../validators/ai.validator';

function stripMarkdownFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  return trimmed;
}

async function generateStrictGeminiJson<TSchema extends z.ZodTypeAny>(
  prompt: string,
  schema: TSchema,
): Promise<z.infer<TSchema>> {
  const client = getGeminiClient();
  if (!client) {
    throw new ApiError(
      503,
      'Gemini AI is not configured on the server. Set GEMINI_API_KEY in server/.env.',
      'AI_NOT_CONFIGURED',
    );
  }

  let rawText: string | undefined;
  try {
    const response = await Promise.race([
      client.models.generateContent({
        model: getGeminiModelName(),
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          temperature: 0.4,
        },
      }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Gemini request timed out')), 20_000),
      ),
    ]);
    rawText = response.text;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Gemini request failed';
    throw new ApiError(502, `AI service error: ${message}`, 'AI_UPSTREAM_ERROR');
  }

  if (!rawText) {
    throw new ApiError(502, 'AI returned an empty response', 'AI_EMPTY_RESPONSE');
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(stripMarkdownFences(rawText));
  } catch {
    throw new ApiError(502, 'AI returned malformed JSON', 'AI_INVALID_JSON');
  }

  const validated = schema.safeParse(parsedJson);
  if (!validated.success) {
    throw new ApiError(
      502,
      'AI response did not match the expected structure',
      'AI_SCHEMA_MISMATCH',
    );
  }

  return validated.data;
}

async function resolveSubjectName(userId: string, subjectId?: string): Promise<string | undefined> {
  if (!subjectId) return undefined;
  const subject = await SubjectModel.findOne({ _id: subjectId, userId })
    .select('name code')
    .lean();
  if (!subject) {
    throw ApiError.notFound('Subject not found', 'SUBJECT_NOT_FOUND');
  }
  return `${subject.code} — ${subject.name}`;
}

export async function explainTopicWithAi(
  userId: string,
  input: AiExplainBody,
): Promise<AiExplainResult> {
  const subjectName = await resolveSubjectName(userId, input.subjectId);

  const prompt = [
    'You are an expert college tutor for StudySphere.',
    `Explain the topic below at a "${input.level}" level.`,
    subjectName ? `Course context: ${subjectName}` : '',
    `Topic: ${input.topic}`,
    'Return STRICT JSON matching this exact shape:',
    '{"explanation":"clear multi-sentence explanation","keyPoints":["point 1","point 2"],"example":"concrete worked example or analogy","commonMistake":"common exam pitfall"}',
  ]
    .filter(Boolean)
    .join('\n');

  const result = await generateStrictGeminiJson(prompt, aiExplainOutputSchema);
  return {
    topic: input.topic,
    ...(subjectName ? { subjectName } : {}),
    ...result,
  };
}

export async function summarizeTextWithAi(
  userId: string,
  input: AiSummarizeBody,
): Promise<AiSummarizeResult> {
  const subjectName = await resolveSubjectName(userId, input.subjectId);

  const prompt = [
    'You are an academic study assistant summarizing lecture notes or textbook excerpts.',
    `Preferred format style: ${input.format}`,
    subjectName ? `Course context: ${subjectName}` : '',
    'Return STRICT JSON matching this exact shape:',
    '{"summary":"concise 2-4 sentence synthesis","keyTakeaways":["takeaway 1","takeaway 2"],"termsToRemember":[{"term":"Term","definition":"Brief definition"}]}',
    '',
    'Text to summarize:',
    input.text,
  ]
    .filter(Boolean)
    .join('\n');

  return generateStrictGeminiJson(prompt, aiSummarizeOutputSchema);
}

export async function generateQuizWithAi(
  userId: string,
  input: AiQuizBody,
): Promise<AiQuizResult> {
  const subjectName = await resolveSubjectName(userId, input.subjectId);
  if (!subjectName) {
    throw ApiError.notFound('Subject not found', 'SUBJECT_NOT_FOUND');
  }

  const prompt = [
    'You are a university professor creating exam-quality practice questions.',
    `Subject: ${subjectName}`,
    input.topic ? `Focus topic: ${input.topic}` : 'Focus: core concepts of this subject',
    `Generate EXACTLY ${input.mcqCount} MCQs (each with 4 options and correctIndex 0..3) and EXACTLY ${input.shortAnswerCount} short-answer questions.`,
    'Return STRICT JSON matching this exact shape:',
    '{"mcqs":[{"id":"mcq_1","question":"...","options":["A","B","C","D"],"correctIndex":0,"explanation":"..."}],"shortAnswers":[{"id":"sa_1","question":"...","sampleAnswer":"...","keyPoints":["point 1"]}]}',
  ].join('\n');

  const result = await generateStrictGeminiJson(prompt, aiQuizOutputSchema);
  return {
    subjectName,
    ...(input.topic ? { topic: input.topic } : {}),
    ...result,
  };
}
