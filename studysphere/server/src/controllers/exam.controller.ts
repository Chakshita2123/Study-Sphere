import type { Request, Response } from 'express';
import { createExam, deleteExam, listExams, updateExam } from '../services/exam.service';
import { ApiError } from '../utils/ApiError';
import { sendSuccess } from '../utils/apiResponse';
import { asyncHandler } from '../utils/asyncHandler';
import type { CreateExamInput, ListExamsQuery, UpdateExamInput } from '../validators/exam.validator';

export const listExamsController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const query = req.query as unknown as ListExamsQuery;
  const exams = await listExams(req.user.id, query);
  sendSuccess(res, exams);
});

export const createExamController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const exam = await createExam(req.user.id, req.body as CreateExamInput);
  sendSuccess(res, exam, { statusCode: 201, message: 'Exam added' });
});

export const updateExamController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const exam = await updateExam(req.user.id, req.params.id as string, req.body as UpdateExamInput);
  sendSuccess(res, exam, { message: 'Exam updated' });
});

export const deleteExamController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const result = await deleteExam(req.user.id, req.params.id as string);
  sendSuccess(res, result, { message: 'Exam deleted' });
});
