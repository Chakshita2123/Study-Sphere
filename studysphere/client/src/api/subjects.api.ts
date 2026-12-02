import type { SubjectDto } from '@shared/types/domain';
import { apiRequest } from './client';

export interface CreateSubjectPayload {
  name: string;
  code: string;
  color: string;
  difficulty: 1 | 2 | 3 | 4 | 5;
  attendanceTarget: number;
  weeklyStudyTargetHours: number;
}

export type UpdateSubjectPayload = Partial<CreateSubjectPayload>;

export const subjectKeys = {
  all: ['subjects'] as const,
};

export function listSubjectsApi(): Promise<SubjectDto[]> {
  return apiRequest<SubjectDto[]>('/subjects');
}

export function createSubjectApi(payload: CreateSubjectPayload): Promise<SubjectDto> {
  return apiRequest<SubjectDto>('/subjects', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateSubjectApi(id: string, payload: UpdateSubjectPayload): Promise<SubjectDto> {
  return apiRequest<SubjectDto>(`/subjects/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteSubjectApi(id: string): Promise<{ deleted: true }> {
  return apiRequest<{ deleted: true }>(`/subjects/${id}`, {
    method: 'DELETE',
  });
}
