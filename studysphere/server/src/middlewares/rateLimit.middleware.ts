import rateLimit from 'express-rate-limit';
import type { ApiErrorResponse } from '@shared/types/api';

function buildRateLimitResponse(message: string): ApiErrorResponse {
  return {
    success: false,
    error: {
      code: 'RATE_LIMIT_EXCEEDED',
      message,
    },
  };
}

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: buildRateLimitResponse('Too many authentication attempts. Please try again later.'),
});

export const aiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: buildRateLimitResponse('AI request limit reached. Please wait a few minutes before trying again.'),
});
