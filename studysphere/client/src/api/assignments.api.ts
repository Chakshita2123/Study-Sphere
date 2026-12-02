import type { PaginationMeta } from '@shared/types/api';
import type {
  AssignmentDto,
  AssignmentPriority,
  AssignmentStatus,
} from '@shared/types/domain';
import { apiRequest, apiRequestWithMeta } from './client';

export interface ListAssignmentsParams {
  subjectId?: string;
  status?: AssignmentStatus | '';
  priority?: AssignmentPriority | '';
  overdue?: 'true' | 'false' | '';
  q?: string;
  sortBy?: 'dueDate' | 'priority' | 'createdAt';
  sortOrder?: 'asc' | 'desc';
  page?: number;
  limit?: number;
}

export interface CreateAssignmentPayload {
  subjectId: string;
  title: string;
  description?: string;
  dueDate: string;
  priority: AssignmentPriority;
  status: AssignmentStatus;
  estimatedHours: number;
}

export type UpdateAssignmentPayload = Partial<CreateAssignmentPayload>;

export const assignmentKeys = {
  all: ['assignments'] as const,
  list: (params: ListAssignmentsParams) => ['assignments', 'list', params] as const,
};

export function listAssignmentsApi(
  params: ListAssignmentsParams,
): Promise<{ data: AssignmentDto[]; meta?: PaginationMeta }> {
  const search = new URLSearchParams();
  if (params.subjectId) search.set('subjectId', params.subjectId);
  if (params.status) search.set('status', params.status);
  if (params.priority) search.set('priority', params.priority);
  if (params.overdue) search.set('overdue', params.overdue);
  if (params.q) search.set('q', params.q);
  if (params.sortBy) search.set('sortBy', params.sortBy);
  if (params.sortOrder) search.set('sortOrder', params.sortOrder);
  if (params.page) search.set('page', String(params.page));
  if (params.limit) search.set('limit', String(params.limit));

  const qs = search.toString();
  return apiRequestWithMeta<AssignmentDto[]>(`/assignments${qs ? `?${qs}` : ''}`);
}

export function createAssignmentApi(payload: CreateAssignmentPayload): Promise<AssignmentDto> {
  return apiRequest<AssignmentDto>('/assignments', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateAssignmentApi(
  id: string,
  payload: UpdateAssignmentPayload,
): Promise<AssignmentDto> {
  return apiRequest<AssignmentDto>(`/assignments/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function deleteAssignmentApi(id: string): Promise<{ deleted: true }> {
  return apiRequest<{ deleted: true }>(`/assignments/${id}`, {
    method: 'DELETE',
  });
}
