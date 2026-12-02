import type { SubjectDto } from '@shared/types/domain';
import { AssignmentModel } from '../models/Assignment';
import { AttendanceModel } from '../models/Attendance';
import { ExamModel } from '../models/Exam';
import { StudySessionModel } from '../models/StudySession';
import { SubjectModel, toSubjectDto } from '../models/Subject';
import { TimetableModel } from '../models/Timetable';
import { UserModel } from '../models/User';
import { ApiError } from '../utils/ApiError';
import type { CreateSubjectInput, UpdateSubjectInput } from '../validators/subject.validator';
import { deleteNotesForSubject } from './note.service';

export async function listSubjects(userId: string): Promise<SubjectDto[]> {
  const subjects = await SubjectModel.find({ userId }).sort({ name: 1 });
  return subjects.map(toSubjectDto);
}

export async function createSubject(
  userId: string,
  input: CreateSubjectInput,
): Promise<SubjectDto> {
  let attendanceTarget = input.attendanceTarget;
  if (attendanceTarget === undefined) {
    const user = await UserModel.findById(userId).select('defaultAttendanceTarget').lean();
    attendanceTarget = user?.defaultAttendanceTarget ?? 75;
  }

  const subject = await SubjectModel.create({
    userId,
    name: input.name,
    code: input.code,
    color: input.color,
    difficulty: input.difficulty,
    attendanceTarget,
    weeklyStudyTargetHours: input.weeklyStudyTargetHours,
  });

  return toSubjectDto(subject);
}

export async function updateSubject(
  userId: string,
  subjectId: string,
  input: UpdateSubjectInput,
): Promise<SubjectDto> {
  const subject = await SubjectModel.findOneAndUpdate(
    { _id: subjectId, userId },
    { $set: input },
    { new: true, runValidators: true },
  );

  if (!subject) {
    throw ApiError.notFound('Subject not found', 'SUBJECT_NOT_FOUND');
  }

  return toSubjectDto(subject);
}

export async function deleteSubject(userId: string, subjectId: string): Promise<{ deleted: true }> {
  const subject = await SubjectModel.findOneAndDelete({ _id: subjectId, userId });
  if (!subject) {
    throw ApiError.notFound('Subject not found', 'SUBJECT_NOT_FOUND');
  }

  await Promise.all([
    AttendanceModel.deleteMany({ userId, subjectId }),
    AssignmentModel.deleteMany({ userId, subjectId }),
    TimetableModel.deleteMany({ userId, subjectId }),
    ExamModel.deleteMany({ userId, subjectId }),
    StudySessionModel.deleteMany({ userId, subjectId }),
    deleteNotesForSubject(userId, subjectId),
  ]);

  return { deleted: true };
}
