import type { Request, Response } from 'express';
import {
  createAttendanceRecord,
  deleteAttendanceRecord,
  getAttendanceSummary,
  listAttendanceRecords,
  updateAttendanceRecord,
} from '../services/attendance.service';
import { ApiError } from '../utils/ApiError';
import { sendSuccess } from '../utils/apiResponse';
import { asyncHandler } from '../utils/asyncHandler';
import type {
  CreateAttendanceInput,
  ListAttendanceQuery,
  UpdateAttendanceInput,
} from '../validators/attendance.validator';

export const getAttendanceSummaryController = asyncHandler(
  async (req: Request, res: Response) => {
    if (!req.user) throw ApiError.unauthorized();
    const summary = await getAttendanceSummary(req.user.id);
    sendSuccess(res, summary);
  },
);

export const listAttendanceController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const query = req.query as unknown as ListAttendanceQuery;
  const { records, meta } = await listAttendanceRecords(req.user.id, query);
  sendSuccess(res, records, { meta });
});

export const createAttendanceController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const record = await createAttendanceRecord(
    req.user.id,
    req.user.timezone,
    req.body as CreateAttendanceInput,
  );
  sendSuccess(res, record, { statusCode: 201, message: 'Attendance recorded' });
});

export const updateAttendanceController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const record = await updateAttendanceRecord(
    req.user.id,
    req.params.id as string,
    req.body as UpdateAttendanceInput,
  );
  sendSuccess(res, record, { message: 'Attendance updated' });
});

export const deleteAttendanceController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const result = await deleteAttendanceRecord(req.user.id, req.params.id as string);
  sendSuccess(res, result, { message: 'Attendance deleted' });
});
