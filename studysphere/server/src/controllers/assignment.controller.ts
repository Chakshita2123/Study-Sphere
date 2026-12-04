import type { Request, Response } from 'express';
import {
  createAssignment,
  deleteAssignment,
  listAssignments,
  updateAssignment,
} from '../services/assignment.service';
import { ApiError } from '../utils/ApiError';
import { sendSuccess } from '../utils/apiResponse';
import { asyncHandler } from '../utils/asyncHandler';
import type {
  CreateAssignmentInput,
  ListAssignmentsQuery,
  UpdateAssignmentInput,
} from '../validators/assignment.validator';

export const listAssignmentsController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const query = req.query as unknown as ListAssignmentsQuery;
  const { assignments, meta } = await listAssignments(req.user.id, query, req.user.timezone);
  sendSuccess(res, assignments, { meta });
});

export const createAssignmentController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const assignment = await createAssignment(
    req.user.id,
    req.body as CreateAssignmentInput,
    req.user.timezone,
  );
  sendSuccess(res, assignment, { statusCode: 201, message: 'Assignment created' });
});

export const updateAssignmentController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const assignment = await updateAssignment(
    req.user.id,
    req.params.id as string,
    req.body as UpdateAssignmentInput,
    req.user.timezone,
  );
  sendSuccess(res, assignment, { message: 'Assignment updated' });
});

export const deleteAssignmentController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const result = await deleteAssignment(req.user.id, req.params.id as string);
  sendSuccess(res, result, { message: 'Assignment deleted' });
});
