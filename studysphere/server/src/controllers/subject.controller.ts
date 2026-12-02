import type { Request, Response } from 'express';
import {
  createSubject,
  deleteSubject,
  listSubjects,
  updateSubject,
} from '../services/subject.service';
import { ApiError } from '../utils/ApiError';
import { sendSuccess } from '../utils/apiResponse';
import { asyncHandler } from '../utils/asyncHandler';
import type { CreateSubjectInput, UpdateSubjectInput } from '../validators/subject.validator';

export const listSubjectsController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const subjects = await listSubjects(req.user.id);
  sendSuccess(res, subjects);
});

export const createSubjectController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const subject = await createSubject(req.user.id, req.body as CreateSubjectInput);
  sendSuccess(res, subject, { statusCode: 201, message: 'Subject created' });
});

export const updateSubjectController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const subject = await updateSubject(
    req.user.id,
    req.params.id as string,
    req.body as UpdateSubjectInput,
  );
  sendSuccess(res, subject, { message: 'Subject updated' });
});

export const deleteSubjectController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const result = await deleteSubject(req.user.id, req.params.id as string);
  sendSuccess(res, result, { message: 'Subject deleted' });
});
