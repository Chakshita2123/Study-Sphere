import type { Request, Response } from 'express';
import {
  createStudySession,
  deleteStudySession,
  getSessionAnalytics,
  listStudySessions,
  recordFocusInterruption,
} from '../services/session.service';
import { ApiError } from '../utils/ApiError';
import { sendSuccess } from '../utils/apiResponse';
import { asyncHandler } from '../utils/asyncHandler';
import type {
  CreateInterruptionInput,
  CreateSessionInput,
  ListSessionsQuery,
  SessionAnalyticsQuery,
} from '../validators/session.validator';

export const listSessionsController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const query = req.query as unknown as ListSessionsQuery;
  const { sessions, meta } = await listStudySessions(req.user.id, query);
  sendSuccess(res, sessions, { meta });
});

export const createSessionController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const session = await createStudySession(
    req.user.id,
    req.user.timezone,
    req.body as CreateSessionInput,
  );
  sendSuccess(res, session, { statusCode: 201, message: 'Study session logged' });
});

export const deleteSessionController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const result = await deleteStudySession(req.user.id, req.params.id as string);
  sendSuccess(res, result, { message: 'Study session deleted' });
});

export const createInterruptionController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const interruption = await recordFocusInterruption(
    req.user.id,
    req.user.timezone,
    req.body as CreateInterruptionInput,
  );
  sendSuccess(res, interruption, { statusCode: 201, message: 'Interruption recorded' });
});

export const getSessionAnalyticsController = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.user) throw ApiError.unauthorized();
    const query = req.query as unknown as SessionAnalyticsQuery;
    const analytics = await getSessionAnalytics(req.user.id, req.user.timezone, query.days);
    sendSuccess(res, analytics);
  },
);
