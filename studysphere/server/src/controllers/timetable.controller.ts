import type { Request, Response } from 'express';
import {
  createTimetableSlot,
  deleteTimetableSlot,
  getTodayTimetable,
  listTimetableSlots,
  updateTimetableSlot,
} from '../services/timetable.service';
import { ApiError } from '../utils/ApiError';
import { sendSuccess } from '../utils/apiResponse';
import { asyncHandler } from '../utils/asyncHandler';
import type {
  CreateTimetableSlotInput,
  ListTimetableQuery,
  UpdateTimetableSlotInput,
} from '../validators/timetable.validator';

export const listTimetableController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const query = req.query as unknown as ListTimetableQuery;
  const slots = await listTimetableSlots(req.user.id, query);
  sendSuccess(res, slots);
});

export const getTodayTimetableController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const slots = await getTodayTimetable(req.user.id, req.user.timezone);
  sendSuccess(res, slots);
});

export const createTimetableController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const slot = await createTimetableSlot(req.user.id, req.body as CreateTimetableSlotInput);
  sendSuccess(res, slot, { statusCode: 201, message: 'Class added to timetable' });
});

export const updateTimetableController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const slot = await updateTimetableSlot(
    req.user.id,
    req.params.id as string,
    req.body as UpdateTimetableSlotInput,
  );
  sendSuccess(res, slot, { message: 'Timetable slot updated' });
});

export const deleteTimetableController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const result = await deleteTimetableSlot(req.user.id, req.params.id as string);
  sendSuccess(res, result, { message: 'Timetable slot deleted' });
});
