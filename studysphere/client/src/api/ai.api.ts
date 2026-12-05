import type {
  AiExplainResult,
  AiQuizResult,
  AiSummarizeResult,
} from '@shared/types/domain';
import { apiRequest } from './client';

export interface AiExplainPayload {
  subjectId?: string;
  topic?: string;
  instruction?: string;
  level: 'simple' | 'detailed';
  file?: File;
}

export interface AiSummarizePayload {
  subjectId?: string;
  text?: string;
  instruction?: string;
  style: 'short' | 'bullets' | 'exam-notes';
  file?: File;
}

export interface AiQuizPayload {
  subjectId?: string;
  topic?: string;
  instruction?: string;
  count: number;
  difficulty: 'easy' | 'medium' | 'hard';
  file?: File;
}

function buildAiRequestInit(
  fields: Record<string, string | number | undefined>,
  file?: File,
): RequestInit {
  if (!file) {
    return {
      method: 'POST',
      body: JSON.stringify(fields),
    };
  }

  const formData = new FormData();
  formData.append('file', file);
  for (const [key, value] of Object.entries(fields)) {
    if (value !== undefined && String(value).trim().length > 0) {
      formData.append(key, String(value));
    }
  }

  return {
    method: 'POST',
    body: formData,
  };
}

export function explainTopicApi(payload: AiExplainPayload): Promise<AiExplainResult> {
  const { file, ...fields } = payload;
  return apiRequest<AiExplainResult>('/ai/explain', buildAiRequestInit(fields, file));
}

export function summarizeTextApi(payload: AiSummarizePayload): Promise<AiSummarizeResult> {
  const { file, ...fields } = payload;
  return apiRequest<AiSummarizeResult>('/ai/summarize', buildAiRequestInit(fields, file));
}

export function generateQuizApi(payload: AiQuizPayload): Promise<AiQuizResult> {
  const { file, ...fields } = payload;
  return apiRequest<AiQuizResult>('/ai/quiz', buildAiRequestInit(fields, file));
}
