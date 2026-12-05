import type { PaginationMeta } from '@shared/types/api';
import type { StudyBlockStatus, StudyMood, StudyPlanDto } from '@shared/types/domain';
import { apiRequest, apiRequestWithMeta } from './client';

export interface GeneratePlanPayload {
  availableHours: number;
  mood?: StudyMood;
  note?: string;
  userNote?: string;
  startTime?: string;
}

export interface ReplanPayload {
  availableHours?: number;
  mood?: StudyMood;
  note?: string;
  userNote?: string;
}

export const planKeys = {
  all: ['plans'] as const,
  today: ['plans', 'today'] as const,
  history: (page: number) => ['plans', 'history', page] as const,
};

export function getTodayPlanApi(): Promise<StudyPlanDto | null> {
  return apiRequest<StudyPlanDto | null>('/plans/today');
}

export function listPlansApi(
  page = 1,
  limit = 10,
): Promise<{ data: StudyPlanDto[]; meta?: PaginationMeta }> {
  return apiRequestWithMeta<StudyPlanDto[]>(`/plans?page=${page}&limit=${limit}`);
}

export function generatePlanApi(payload: GeneratePlanPayload): Promise<StudyPlanDto> {
  return apiRequest<StudyPlanDto>('/plans/generate', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function replanDayApi(planId: string, payload: ReplanPayload): Promise<StudyPlanDto> {
  return apiRequest<StudyPlanDto>(`/plans/${planId}/replan`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updatePlanBlockStatusApi(
  planId: string,
  blockId: string,
  status: StudyBlockStatus,
): Promise<StudyPlanDto> {
  return apiRequest<StudyPlanDto>(`/plans/${planId}/blocks/${blockId}`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}
