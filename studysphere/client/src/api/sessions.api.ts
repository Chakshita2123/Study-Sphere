import type { PaginationMeta } from '@shared/types/api';
import type { SessionAnalyticsDto, StudySessionDto } from '@shared/types/domain';
import { apiRequest, apiRequestWithMeta } from './client';

export interface ListSessionsParams {
  subjectId?: string;
  source?: 'manual' | 'plan' | 'pomodoro' | '';
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}

export interface CreateSessionPayload {
  subjectId?: string;
  startedAt?: string;
  durationMinutes: number;
  dateKey?: string;
  source?: 'manual' | 'pomodoro';
  clientRoundId?: string;
  planId?: string;
  planBlockId?: string;
  note?: string;
}

export const sessionKeys = {
  all: ['sessions'] as const,
  analytics: (days: number) => ['sessions', 'analytics', days] as const,
  list: (params: ListSessionsParams) => ['sessions', 'list', params] as const,
};

export function getSessionAnalyticsApi(days = 7): Promise<SessionAnalyticsDto> {
  return apiRequest<SessionAnalyticsDto>(`/sessions/analytics?days=${days}`);
}

export function listSessionsApi(
  params: ListSessionsParams,
): Promise<{ data: StudySessionDto[]; meta?: PaginationMeta }> {
  const search = new URLSearchParams();
  if (params.subjectId) search.set('subjectId', params.subjectId);
  if (params.source) search.set('source', params.source);
  if (params.from) search.set('from', params.from);
  if (params.to) search.set('to', params.to);
  if (params.page) search.set('page', String(params.page));
  if (params.limit) search.set('limit', String(params.limit));

  const qs = search.toString();
  return apiRequestWithMeta<StudySessionDto[]>(`/sessions${qs ? `?${qs}` : ''}`);
}

export function createSessionApi(payload: CreateSessionPayload): Promise<StudySessionDto> {
  return apiRequest<StudySessionDto>('/sessions', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function deleteSessionApi(id: string): Promise<{ deleted: true }> {
  return apiRequest<{ deleted: true }>(`/sessions/${id}`, {
    method: 'DELETE',
  });
}

export interface CreateFocusInterruptionPayload {
  clientRoundId: string;
  subjectId?: string;
  elapsedMinutes: number;
  dateKey?: string;
  reason: 'reset' | 'skipped' | 'cancelled';
}

export function recordFocusInterruptionApi(
  payload: CreateFocusInterruptionPayload,
): Promise<{ id: string; dateKey: string; elapsedMinutes: number; reason: string }> {
  return apiRequest<{ id: string; dateKey: string; elapsedMinutes: number; reason: string }>(
    '/sessions/interruptions',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  );
}
