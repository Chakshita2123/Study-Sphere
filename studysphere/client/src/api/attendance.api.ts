import type { PaginationMeta } from '@shared/types/api';
import type {
  AttendanceRecordDto,
  AttendanceStatus,
  SubjectAttendanceSummary,
} from '@shared/types/domain';
import { apiRequest, apiRequestWithMeta } from './client';

export interface AttendanceSummaryData {
  overall: {
    attended: number;
    totalHeld: number;
    percentage: number;
    subjectsBelowTarget: number;
  };
  subjects: SubjectAttendanceSummary[];
}

export interface ListAttendanceParams {
  subjectId?: string;
  status?: AttendanceStatus | '';
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}

export interface CreateAttendancePayload {
  subjectId: string;
  dateKey?: string;
  slot?: string;
  status: AttendanceStatus;
  note?: string;
}

export const attendanceKeys = {
  all: ['attendance'] as const,
  summary: ['attendance', 'summary'] as const,
  list: (params: ListAttendanceParams) => ['attendance', 'list', params] as const,
};

export function getAttendanceSummaryApi(): Promise<AttendanceSummaryData> {
  return apiRequest<AttendanceSummaryData>('/attendance/summary');
}

export function listAttendanceApi(
  params: ListAttendanceParams,
): Promise<{ data: AttendanceRecordDto[]; meta?: PaginationMeta }> {
  const search = new URLSearchParams();
  if (params.subjectId) search.set('subjectId', params.subjectId);
  if (params.status) search.set('status', params.status);
  if (params.from) search.set('from', params.from);
  if (params.to) search.set('to', params.to);
  if (params.page) search.set('page', String(params.page));
  if (params.limit) search.set('limit', String(params.limit));

  const qs = search.toString();
  return apiRequestWithMeta<AttendanceRecordDto[]>(`/attendance${qs ? `?${qs}` : ''}`);
}

export function createAttendanceApi(
  payload: CreateAttendancePayload,
): Promise<AttendanceRecordDto> {
  return apiRequest<AttendanceRecordDto>('/attendance', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateAttendanceApi(
  id: string,
  payload: { status?: AttendanceStatus; slot?: string; note?: string },
): Promise<AttendanceRecordDto> {
  return apiRequest<AttendanceRecordDto>(`/attendance/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteAttendanceApi(id: string): Promise<{ deleted: true }> {
  return apiRequest<{ deleted: true }>(`/attendance/${id}`, {
    method: 'DELETE',
  });
}
