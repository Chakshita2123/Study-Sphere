import type {
  AiExplainResult,
  AiQuizResult,
  AiSummarizeResult,
} from '@shared/types/domain';
import { apiRequest } from './client';

export interface AiExplainPayload {
  subjectId?: string;
  topic: string;
  level: 'beginner' | 'intermediate' | 'exam_prep';
}

export interface AiSummarizePayload {
  subjectId?: string;
  text: string;
  format: 'bullets' | 'cornell' | 'quick_revision';
}

export interface AiQuizPayload {
  subjectId: string;
  topic?: string;
  mcqCount: number;
  shortAnswerCount: number;
}

export function explainTopicApi(payload: AiExplainPayload): Promise<AiExplainResult> {
  return apiRequest<AiExplainResult>('/ai/explain', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function summarizeTextApi(payload: AiSummarizePayload): Promise<AiSummarizeResult> {
  return apiRequest<AiSummarizeResult>('/ai/summarize', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function generateQuizApi(payload: AiQuizPayload): Promise<AiQuizResult> {
  return apiRequest<AiQuizResult>('/ai/quiz', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
