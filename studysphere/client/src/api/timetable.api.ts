import type { TimetableSlotDto, TimetableSlotType } from '@shared/types/domain';
import { apiRequest } from './client';

export interface CreateTimetableSlotPayload {
  subjectId: string;
  dayOfWeek: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  startTime: string;
  endTime: string;
  room?: string;
  type: TimetableSlotType;
}

export type UpdateTimetableSlotPayload = Partial<CreateTimetableSlotPayload>;

export const timetableKeys = {
  all: ['timetable'] as const,
  today: ['timetable', 'today'] as const,
};

export function listTimetableApi(): Promise<TimetableSlotDto[]> {
  return apiRequest<TimetableSlotDto[]>('/timetable');
}

export function getTodayTimetableApi(): Promise<TimetableSlotDto[]> {
  return apiRequest<TimetableSlotDto[]>('/timetable/today');
}

export function createTimetableSlotApi(
  payload: CreateTimetableSlotPayload,
): Promise<TimetableSlotDto> {
  return apiRequest<TimetableSlotDto>('/timetable', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateTimetableSlotApi(
  id: string,
  payload: UpdateTimetableSlotPayload,
): Promise<TimetableSlotDto> {
  return apiRequest<TimetableSlotDto>(`/timetable/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteTimetableSlotApi(id: string): Promise<{ deleted: true }> {
  return apiRequest<{ deleted: true }>(`/timetable/${id}`, {
    method: 'DELETE',
  });
}
