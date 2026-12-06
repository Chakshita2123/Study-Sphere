import type { Request, Response } from 'express';
import {
  clearSampleDataForUser,
  getSampleDataStatus,
  loadSampleDataForUser,
} from '../services/sampleData.service';
import { ApiError } from '../utils/ApiError';
import { sendSuccess } from '../utils/apiResponse';
import { asyncHandler } from '../utils/asyncHandler';

export const getSampleDataStatusController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const status = await getSampleDataStatus(req.user.id);
  sendSuccess(res, status);
});

export const loadSampleDataController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const summary = await loadSampleDataForUser(req.user.id, req.user.timezone);
  sendSuccess(res, summary, {
    statusCode: 201,
    message: 'Sample semester data loaded for your account',
  });
});

export const clearSampleDataController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const result = await clearSampleDataForUser(req.user.id);
  sendSuccess(res, result, { message: 'Sample data cleared from your account' });
});
