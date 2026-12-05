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
  type AiQuizParsedOutput,
  type AiSummarizeBody,
} from '../validators/ai.validator';

const AI_TIMEOUT_MS = 18_000;

const ACADEMIC_SYSTEM_INSTRUCTION = [
  'You are StudySphere, an accurate, concise, student-friendly academic study assistant.',
  'Stay strictly focused on academic and educational help.',
  'Never invent facts, citations, or formulas; if you are unsure or the topic is ambiguous, clearly say so in your response.',
  'Always return valid JSON matching the requested schema.',
].join(' ');

export function sanitizeAiInput(raw: string, maxLength: number): string {
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/```+/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, maxLength);
}

function stripMarkdownFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith('```')) {
    return trimmed.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  }
  return trimmed;
}

export type QuizJsonParseResult =
  | { ok: true; data: AiQuizParsedOutput }
  | { ok: false; code: 'AI_INVALID_JSON' | 'AI_SCHEMA_MISMATCH'; message: string };

/**
 * Pure parser and Zod validator for Gemini quiz JSON responses.
 */
export function parseAndValidateQuizJson(rawText: string): QuizJsonParseResult {
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(stripMarkdownFences(rawText));
  } catch {
    return {
      ok: false,
      code: 'AI_INVALID_JSON',
      message: 'Quiz response was not valid JSON.',
    };
  }

  const validated = aiQuizOutputSchema.safeParse(parsedJson);
  if (!validated.success) {
    return {
      ok: false,
      code: 'AI_SCHEMA_MISMATCH',
      message: 'Quiz response did not match the expected question structure.',
    };
  }

  return { ok: true, data: validated.data };
}

async function callGeminiRawJson(prompt: string): Promise<string> {
  const client = getGeminiClient();
  if (!client) {
    throw new ApiError(
      503,
      'AI assistant is currently unavailable. Please try again later.',
      'AI_NOT_CONFIGURED',
    );
  }

  let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
  try {
    const response = await Promise.race([
      client.models.generateContent({
        model: getGeminiModelName(),
        contents: prompt,
        config: {
          systemInstruction: ACADEMIC_SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          temperature: 0.35,
        },
      }),
      new Promise<never>((_, reject) => {
        timeoutHandle = setTimeout(() => reject(new Error('AI_TIMEOUT')), AI_TIMEOUT_MS);
      }),
    ]);

    if (!response.text) {
      throw new ApiError(502, 'AI assistant returned an empty response. Please try again.', 'AI_EMPTY_RESPONSE');
    }
    return response.text;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    const rawMsg = error instanceof Error ? error.message.toLowerCase() : '';
    if (rawMsg.includes('ai_timeout') || rawMsg.includes('timeout')) {
      throw new ApiError(
        504,
        'The AI assistant took too long to respond. Please try again.',
        'AI_TIMEOUT',
      );
    }
    if (rawMsg.includes('429') || rawMsg.includes('quota') || rawMsg.includes('rate')) {
      throw new ApiError(
        429,
        'AI request limit reached right now. Please wait a moment and try again.',
        'AI_RATE_LIMITED',
      );
    }
    throw new ApiError(
      502,
      'AI assistant is temporarily unavailable. Please try again.',
      'AI_UPSTREAM_ERROR',
    );
  } finally {
    if (timeoutHandle !== undefined) {
      clearTimeout(timeoutHandle);
    }
  }
}

async function generateStrictGeminiJson<TSchema extends z.ZodTypeAny>(
  prompt: string,
  schema: TSchema,
): Promise<z.infer<TSchema>> {
  const rawText = await callGeminiRawJson(prompt);

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(stripMarkdownFences(rawText));
  } catch {
    throw new ApiError(502, 'AI returned an unreadable response. Please try again.', 'AI_INVALID_JSON');
  }

  const validated = schema.safeParse(parsedJson);
  if (!validated.success) {
    throw new ApiError(
      502,
      'AI response did not match the expected structure. Please try again.',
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

function normalizeExplainLevel(
  level: AiExplainBody['level'],
): 'simple' | 'detailed' {
  if (level === 'detailed' || level === 'intermediate' || level === 'exam_prep') {
    return 'detailed';
  }
  return 'simple';
}

function resolveSummarizeStyle(
  input: AiSummarizeBody,
): 'short' | 'bullets' | 'exam-notes' {
  if (input.style) return input.style;
  if (input.format === 'quick_revision') return 'exam-notes';
  if (input.format === 'cornell') return 'short';
  return 'bullets';
}

export async function explainTopicWithAi(
  userId: string,
  input: AiExplainBody,
): Promise<AiExplainResult> {
  const subjectName = await resolveSubjectName(userId, input.subjectId);
  const cleanTopic = sanitizeAiInput(input.topic, 200);
  const level = normalizeExplainLevel(input.level);

  const levelInstruction =
    level === 'simple'
      ? 'Use plain, intuitive language suitable for someone seeing the concept for the first time.'
      : 'Provide a thorough, college-level explanation with underlying mechanisms, edge cases, and exam nuances.';

  const prompt = [
    `Explain the academic topic below at a "${level}" level.`,
    levelInstruction,
    subjectName ? `Course context: ${subjectName}` : '',
    `Topic: ${cleanTopic}`,
    'If the topic is unclear or outside standard curriculum knowledge, state what you are unsure about instead of guessing.',
    'Return STRICT JSON matching this exact shape:',
    '{"explanation":"clear explanation in markdown","keyPoints":["point 1","point 2"],"example":"concrete worked example or analogy","commonMistake":"common exam pitfall"}',
  ]
    .filter(Boolean)
    .join('\n');

  const result = await generateStrictGeminiJson(prompt, aiExplainOutputSchema);
  return {
    topic: cleanTopic,
    level,
    ...(subjectName ? { subjectName } : {}),
    ...result,
  };
}

export async function summarizeTextWithAi(
  userId: string,
  input: AiSummarizeBody,
): Promise<AiSummarizeResult> {
  const subjectName = await resolveSubjectName(userId, input.subjectId);
  const cleanText = sanitizeAiInput(input.text, 15000);
  const style = resolveSummarizeStyle(input);

  const styleInstruction =
    style === 'short'
      ? 'Keep the summary ultra-concise (2-3 tight sentences) with only essential takeaways.'
      : style === 'exam-notes'
        ? 'Format takeaways as high-yield exam revision notes emphasizing definitions, formulas, and distinctions.'
        : 'Organize key takeaways as crisp, scannable bullet points.';

  const prompt = [
    'Summarize the study text provided below faithfully without adding unstated claims.',
    `Summary style: ${style}. ${styleInstruction}`,
    subjectName ? `Course context: ${subjectName}` : '',
    'Return STRICT JSON matching this exact shape:',
    '{"summary":"concise synthesis","keyTakeaways":["takeaway 1","takeaway 2"],"termsToRemember":[{"term":"Term","definition":"Brief definition"}]}',
    '',
    'Text to summarize:',
    cleanText,
  ]
    .filter(Boolean)
    .join('\n');

  const result = await generateStrictGeminiJson(prompt, aiSummarizeOutputSchema);
  return {
    style,
    ...result,
  };
}

export async function generateQuizWithAi(
  userId: string,
  input: AiQuizBody,
): Promise<AiQuizResult> {
  const subjectName = await resolveSubjectName(userId, input.subjectId);
  const cleanTopic = input.topic ? sanitizeAiInput(input.topic, 200) : undefined;
  const difficulty = input.difficulty ?? 'medium';
  const mcqCount = input.count ?? input.mcqCount ?? 5;
  const shortAnswerCount =
    input.shortAnswerCount ?? Math.min(3, Math.max(1, Math.floor(mcqCount / 2)));

  const prompt = [
    `Create a "${difficulty}" difficulty practice quiz for a college student.`,
    subjectName ? `Subject: ${subjectName}` : '',
    cleanTopic ? `Focus topic: ${cleanTopic}` : 'Focus: core concepts of this subject',
    `Generate EXACTLY ${mcqCount} MCQs (each with 4 distinct options and integer correctIndex 0..3) and EXACTLY ${shortAnswerCount} short-answer questions.`,
    'Only write questions with verifiable, unambiguous answers.',
    'Return STRICT JSON matching this exact shape:',
    '{"mcqs":[{"id":"mcq_1","question":"...","options":["A","B","C","D"],"correctIndex":0,"explanation":"..."}],"shortAnswers":[{"id":"sa_1","question":"...","modelAnswer":"...","keyPoints":["point 1"]}]}',
  ]
    .filter(Boolean)
    .join('\n');

  let parsed = parseAndValidateQuizJson(await callGeminiRawJson(prompt));

  // Retry once if the first JSON output failed validation
  if (!parsed.ok) {
    const retryPrompt = [
      prompt,
      '',
      'IMPORTANT: Your previous response failed strict JSON schema validation.',
      'Output ONLY raw JSON with NO markdown fences, EXACTLY 4 options per MCQ, integer correctIndex between 0 and 3, and non-empty "modelAnswer" on every short-answer question.',
    ].join('\n');
    parsed = parseAndValidateQuizJson(await callGeminiRawJson(retryPrompt));
  }

  if (!parsed.ok) {
    throw new ApiError(
      502,
      'Could not generate a valid practice quiz right now. Please try again.',
      'AI_INVALID_QUIZ',
    );
  }

  return {
    ...(subjectName ? { subjectName } : {}),
    ...(cleanTopic ? { topic: cleanTopic } : {}),
    difficulty,
    mcqs: parsed.data.mcqs,
    shortAnswers: parsed.data.shortAnswers.map((sa) => ({
      ...sa,
      sampleAnswer: sa.modelAnswer,
    })),
  };
}
