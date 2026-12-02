import type { Request, Response } from 'express';
import { getDashboardOverview } from '../services/dashboard.service';
import { ApiError } from '../utils/ApiError';
import { sendSuccess } from '../utils/apiResponse';
import { asyncHandler } from '../utils/asyncHandler';

export const getDashboardController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const data = await getDashboardOverview(req.user.id, req.user.timezone);
  sendSuccess(res, data);
});
