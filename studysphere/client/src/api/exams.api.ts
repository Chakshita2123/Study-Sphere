import type { ExamDto, ExamType } from '@shared/types/domain';
import { apiRequest } from './client';

export interface CreateExamPayload {
  subjectId: string;
  title: string;
  date: string;
  startTime?: string;
  type: ExamType;
  weightage?: number;
}

export type UpdateExamPayload = Partial<CreateExamPayload>;

export const examKeys = {
  all: ['exams'] as const,
};

export function listExamsApi(upcoming?: boolean): Promise<ExamDto[]> {
  const qs = upcoming === undefined ? '' : `?upcoming=${String(upcoming)}`;
  return apiRequest<ExamDto[]>(`/exams${qs}`);
}

export function createExamApi(payload: CreateExamPayload): Promise<ExamDto> {
  return apiRequest<ExamDto>('/exams', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateExamApi(id: string, payload: UpdateExamPayload): Promise<ExamDto> {
  return apiRequest<ExamDto>(`/exams/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteExamApi(id: string): Promise<{ deleted: true }> {
  return apiRequest<{ deleted: true }>(`/exams/${id}`, {
    method: 'DELETE',
  });
}
