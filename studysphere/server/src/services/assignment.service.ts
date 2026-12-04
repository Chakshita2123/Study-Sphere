import mongoose from 'mongoose';
import type { PaginationMeta } from '@shared/types/api';
import type { AssignmentDto } from '@shared/types/domain';
import {
  AssignmentModel,
  type AssignmentDocument,
  toAssignmentDto,
} from '../models/Assignment';
import { SubjectModel } from '../models/Subject';
import { ApiError } from '../utils/ApiError';
import { buildPaginationMeta } from '../utils/apiResponse';
import type {
  CreateAssignmentInput,
  ListAssignmentsQuery,
  UpdateAssignmentInput,
} from '../validators/assignment.validator';

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function listAssignments(
  userId: string,
  query: ListAssignmentsQuery,
  timeZone = 'Asia/Kolkata',
): Promise<{ assignments: AssignmentDto[]; meta: PaginationMeta }> {
  const now = new Date();
  if (query.overdue === 'true' && query.status === 'completed') {
    return {
      assignments: [],
      meta: buildPaginationMeta(query.page, query.limit, 0),
    };
  }

  const filter: Record<string, unknown> = {
    userId: new mongoose.Types.ObjectId(userId),
  };

  if (query.subjectId) {
    filter.subjectId = new mongoose.Types.ObjectId(query.subjectId);
  }
  if (query.status) {
    filter.status = query.status;
  }
  if (query.priority) {
    filter.priority = query.priority;
  }
  if (query.overdue === 'true') {
    if (!query.status) {
      filter.status = { $ne: 'completed' };
    }
    filter.dueDate = { $lt: now };
  } else if (query.overdue === 'false') {
    filter.$or = [{ status: 'completed' }, { dueDate: { $gte: now } }];
  }
  if (query.q) {
    filter.title = { $regex: escapeRegex(query.q), $options: 'i' };
  }

  const skip = (query.page - 1) * query.limit;
  const sortDirection = query.sortOrder === 'desc' ? -1 : 1;

  if (query.sortBy === 'priority') {
    const [result] = await AssignmentModel.aggregate<{
      items: AssignmentDocument[];
      totalCount: Array<{ count: number }>;
    }>([
      { $match: filter },
      {
        $addFields: {
          priorityRank: {
            $switch: {
              branches: [
                { case: { $eq: ['$priority', 'high'] }, then: 3 },
                { case: { $eq: ['$priority', 'medium'] }, then: 2 },
              ],
              default: 1,
            },
          },
        },
      },
      { $sort: { priorityRank: sortDirection, dueDate: 1 } },
      {
        $facet: {
          items: [{ $skip: skip }, { $limit: query.limit }],
          totalCount: [{ $count: 'count' }],
        },
      },
    ]);

    const items = result?.items ?? [];
    const total = result?.totalCount[0]?.count ?? 0;

    return {
      assignments: items.map((doc) => toAssignmentDto(doc, now, timeZone)),
      meta: buildPaginationMeta(query.page, query.limit, total),
    };
  }

  const sortSpec: Record<string, 1 | -1> =
    query.sortBy === 'createdAt'
      ? { createdAt: sortDirection }
      : { dueDate: sortDirection, createdAt: -1 };

  const [docs, total] = await Promise.all([
    AssignmentModel.find(filter).sort(sortSpec).skip(skip).limit(query.limit),
    AssignmentModel.countDocuments(filter),
  ]);

  return {
    assignments: docs.map((doc) => toAssignmentDto(doc, now, timeZone)),
    meta: buildPaginationMeta(query.page, query.limit, total),
  };
}

export async function createAssignment(
  userId: string,
  input: CreateAssignmentInput,
  timeZone = 'Asia/Kolkata',
): Promise<AssignmentDto> {
  const subjectExists = await SubjectModel.exists({ _id: input.subjectId, userId });
  if (!subjectExists) {
    throw ApiError.notFound('Subject not found', 'SUBJECT_NOT_FOUND');
  }

  const now = new Date();
  const doc = await AssignmentModel.create({
    userId,
    subjectId: input.subjectId,
    title: input.title,
    description: input.description,
    dueDate: input.dueDate,
    priority: input.priority,
    status: input.status,
    estimatedHours: input.estimatedHours,
    ...(input.status === 'completed' ? { completedAt: now } : {}),
  });

  return toAssignmentDto(doc, now, timeZone);
}

export async function updateAssignment(
  userId: string,
  assignmentId: string,
  input: UpdateAssignmentInput,
  timeZone = 'Asia/Kolkata',
): Promise<AssignmentDto> {
  const existing = await AssignmentModel.findOne({ _id: assignmentId, userId });
  if (!existing) {
    throw ApiError.notFound('Assignment not found', 'ASSIGNMENT_NOT_FOUND');
  }

  if (input.subjectId) {
    const subjectExists = await SubjectModel.exists({ _id: input.subjectId, userId });
    if (!subjectExists) {
      throw ApiError.notFound('Subject not found', 'SUBJECT_NOT_FOUND');
    }
  }

  const now = new Date();
  const setFields: Record<string, unknown> = { ...input };
  const unsetFields: Record<string, 1> = {};

  if (input.status === 'completed' && existing.status !== 'completed') {
    setFields.completedAt = now;
  } else if (input.status && input.status !== 'completed') {
    unsetFields.completedAt = 1;
  }

  const doc = await AssignmentModel.findOneAndUpdate(
    { _id: assignmentId, userId },
    {
      $set: setFields,
      ...(Object.keys(unsetFields).length > 0 ? { $unset: unsetFields } : {}),
    },
    { new: true, runValidators: true },
  );

  if (!doc) {
    throw ApiError.notFound('Assignment not found', 'ASSIGNMENT_NOT_FOUND');
  }

  return toAssignmentDto(doc, now, timeZone);
}

export async function deleteAssignment(
  userId: string,
  assignmentId: string,
): Promise<{ deleted: true }> {
  const doc = await AssignmentModel.findOneAndDelete({ _id: assignmentId, userId });
  if (!doc) {
    throw ApiError.notFound('Assignment not found', 'ASSIGNMENT_NOT_FOUND');
  }
  return { deleted: true };
}
