import type { Response } from 'express';
import type { ApiSuccessResponse, PaginationMeta } from '@shared/types/api';

export function sendSuccess<T>(
  res: Response,
  data: T,
  options?: {
    statusCode?: number;
    message?: string;
    meta?: PaginationMeta;
  },
): Response {
  const payload: ApiSuccessResponse<T> = {
    success: true,
    data,
  };

  if (options?.message) {
    payload.message = options.message;
  }

  if (options?.meta) {
    payload.meta = options.meta;
  }

  return res.status(options?.statusCode ?? 200).json(payload);
}

export function buildPaginationMeta(page: number, limit: number, total: number): PaginationMeta {
  return {
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}
