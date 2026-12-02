import type { Request, Response } from 'express';
import {
  generateTodayPlan,
  getTodayPlan,
  listPlans,
  replanRestOfDay,
  updatePlanBlockStatus,
} from '../services/plan.service';
import { ApiError } from '../utils/ApiError';
import { sendSuccess } from '../utils/apiResponse';
import { asyncHandler } from '../utils/asyncHandler';
import type {
  GeneratePlanInput,
  ListPlansQuery,
  ReplanInput,
  UpdateBlockStatusInput,
} from '../validators/plan.validator';

export const getTodayPlanController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const plan = await getTodayPlan(req.user.id, req.user.timezone);
  sendSuccess(res, plan);
});

export const listPlansController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const query = req.query as unknown as ListPlansQuery;
  const { plans, meta } = await listPlans(req.user.id, query);
  sendSuccess(res, plans, { meta });
});

export const generatePlanController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const plan = await generateTodayPlan(
    req.user.id,
    req.user.timezone,
    req.body as GeneratePlanInput,
  );
  sendSuccess(res, plan, { statusCode: 201, message: 'Study plan generated' });
});

export const replanController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const plan = await replanRestOfDay(
    req.user.id,
    req.user.timezone,
    req.params.id as string,
    req.body as ReplanInput,
  );
  sendSuccess(res, plan, { message: 'Remaining schedule re-planned' });
});

export const updateBlockStatusController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const plan = await updatePlanBlockStatus(
    req.user.id,
    req.params.id as string,
    req.params.blockId as string,
    req.body as UpdateBlockStatusInput,
  );
  sendSuccess(res, plan, { message: 'Block status updated' });
});
