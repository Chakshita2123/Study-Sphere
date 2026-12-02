import type { PaginationMeta } from '@shared/types/api';
import type { NoteDto } from '@shared/types/domain';
import { ApiClientError, apiRequest, apiRequestWithMeta, getStoredToken } from './client';

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '') || 'http://localhost:5000/api/v1';

export interface ListNotesParams {
  q?: string;
  subjectId?: string;
  tag?: string;
  page?: number;
  limit?: number;
}

export const noteKeys = {
  all: ['notes'] as const,
  list: (params: ListNotesParams) => ['notes', 'list', params] as const,
};

export function listNotesApi(
  params: ListNotesParams,
): Promise<{ data: NoteDto[]; meta?: PaginationMeta }> {
  const search = new URLSearchParams();
  if (params.q) search.set('q', params.q);
  if (params.subjectId) search.set('subjectId', params.subjectId);
  if (params.tag) search.set('tag', params.tag);
  if (params.page) search.set('page', String(params.page));
  if (params.limit) search.set('limit', String(params.limit));

  const qs = search.toString();
  return apiRequestWithMeta<NoteDto[]>(`/notes${qs ? `?${qs}` : ''}`);
}

export function uploadNoteApi(payload: {
  subjectId: string;
  title: string;
  tags: string;
  file: File;
}): Promise<NoteDto> {
  const formData = new FormData();
  formData.append('subjectId', payload.subjectId);
  formData.append('title', payload.title);
  formData.append('tags', payload.tags);
  formData.append('file', payload.file);

  return apiRequest<NoteDto>('/notes', {
    method: 'POST',
    body: formData,
  });
}

export async function openNotePdfApi(noteId: string, fileName: string): Promise<void> {
  const token = getStoredToken();
  const response = await fetch(`${API_BASE_URL}/notes/${noteId}/download`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });

  if (!response.ok) {
    throw new ApiClientError(response.status, 'Failed to download PDF');
  }

  const blob = await response.blob();
  const blobUrl = URL.createObjectURL(blob);
  const opened = window.open(blobUrl, '_blank', 'noopener,noreferrer');
  if (!opened) {
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
  }
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
}

export function deleteNoteApi(id: string): Promise<{ deleted: true }> {
  return apiRequest<{ deleted: true }>(`/notes/${id}`, {
    method: 'DELETE',
  });
}
