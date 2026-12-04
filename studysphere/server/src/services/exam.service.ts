import type { ExamDto } from '@shared/types/domain';
import { ExamModel, toExamDto } from '../models/Exam';
import { SubjectModel } from '../models/Subject';
import { ApiError } from '../utils/ApiError';
import type { CreateExamInput, ListExamsQuery, UpdateExamInput } from '../validators/exam.validator';

export async function listExams(userId: string, query: ListExamsQuery): Promise<ExamDto[]> {
  const filter: Record<string, unknown> = { userId };
  if (query.subjectId) filter.subjectId = query.subjectId;
  if (query.type) filter.type = query.type;
  if (query.upcoming === 'true') {
    filter.date = { $gte: new Date() };
  } else if (query.upcoming === 'false') {
    filter.date = { $lt: new Date() };
  }

  const docs = await ExamModel.find(filter).sort({ date: 1 });
  return docs.map(toExamDto);
}

export async function createExam(userId: string, input: CreateExamInput): Promise<ExamDto> {
  const subjectExists = await SubjectModel.exists({ _id: input.subjectId, userId });
  if (!subjectExists) {
    throw ApiError.notFound('Subject not found', 'SUBJECT_NOT_FOUND');
  }

  const doc = await ExamModel.create({
    userId,
    subjectId: input.subjectId,
    title: input.title,
    date: input.date,
    ...(input.startTime ? { startTime: input.startTime } : {}),
    type: input.type,
    ...(input.weightage !== undefined ? { weightage: input.weightage } : {}),
  });

  return toExamDto(doc);
}

export async function updateExam(
  userId: string,
  examId: string,
  input: UpdateExamInput,
): Promise<ExamDto> {
  if (input.subjectId) {
    const subjectExists = await SubjectModel.exists({ _id: input.subjectId, userId });
    if (!subjectExists) {
      throw ApiError.notFound('Subject not found', 'SUBJECT_NOT_FOUND');
    }
  }

  const doc = await ExamModel.findOneAndUpdate(
    { _id: examId, userId },
    { $set: input },
    { new: true, runValidators: true },
  );

  if (!doc) {
    throw ApiError.notFound('Exam not found', 'EXAM_NOT_FOUND');
  }

  return toExamDto(doc);
}

export async function deleteExam(userId: string, examId: string): Promise<{ deleted: true }> {
  const doc = await ExamModel.findOneAndDelete({ _id: examId, userId });
  if (!doc) {
    throw ApiError.notFound('Exam not found', 'EXAM_NOT_FOUND');
  }
  return { deleted: true };
}
