import mongoose from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockSubjectFind = vi.fn();
const mockSubjectInsertMany = vi.fn();
const mockSubjectDeleteMany = vi.fn();
const mockSubjectCountDocuments = vi.fn();

const mockAttendanceInsertMany = vi.fn();
const mockAttendanceDeleteMany = vi.fn();
const mockAttendanceCountDocuments = vi.fn();

const mockTimetableInsertMany = vi.fn();
const mockTimetableDeleteMany = vi.fn();
const mockTimetableCountDocuments = vi.fn();

const mockAssignmentInsertMany = vi.fn();
const mockAssignmentDeleteMany = vi.fn();
const mockAssignmentCountDocuments = vi.fn();

const mockExamInsertMany = vi.fn();
const mockExamDeleteMany = vi.fn();
const mockExamCountDocuments = vi.fn();

const mockSessionInsertMany = vi.fn();
const mockSessionDeleteMany = vi.fn();
const mockSessionCountDocuments = vi.fn();

const mockPlanDeleteMany = vi.fn();

vi.mock('../models/Subject', () => ({
  SubjectModel: {
    find: (...args: unknown[]) => mockSubjectFind(...args),
    insertMany: (...args: unknown[]) => mockSubjectInsertMany(...args),
    deleteMany: (...args: unknown[]) => mockSubjectDeleteMany(...args),
    countDocuments: (...args: unknown[]) => mockSubjectCountDocuments(...args),
  },
}));

vi.mock('../models/Attendance', () => ({
  AttendanceModel: {
    insertMany: (...args: unknown[]) => mockAttendanceInsertMany(...args),
    deleteMany: (...args: unknown[]) => mockAttendanceDeleteMany(...args),
    countDocuments: (...args: unknown[]) => mockAttendanceCountDocuments(...args),
  },
}));

vi.mock('../models/Timetable', () => ({
  TimetableModel: {
    insertMany: (...args: unknown[]) => mockTimetableInsertMany(...args),
    deleteMany: (...args: unknown[]) => mockTimetableDeleteMany(...args),
    countDocuments: (...args: unknown[]) => mockTimetableCountDocuments(...args),
  },
}));

vi.mock('../models/Assignment', () => ({
  AssignmentModel: {
    insertMany: (...args: unknown[]) => mockAssignmentInsertMany(...args),
    deleteMany: (...args: unknown[]) => mockAssignmentDeleteMany(...args),
    countDocuments: (...args: unknown[]) => mockAssignmentCountDocuments(...args),
  },
}));

vi.mock('../models/Exam', () => ({
  ExamModel: {
    insertMany: (...args: unknown[]) => mockExamInsertMany(...args),
    deleteMany: (...args: unknown[]) => mockExamDeleteMany(...args),
    countDocuments: (...args: unknown[]) => mockExamCountDocuments(...args),
  },
}));

vi.mock('../models/StudySession', () => ({
  StudySessionModel: {
    insertMany: (...args: unknown[]) => mockSessionInsertMany(...args),
    deleteMany: (...args: unknown[]) => mockSessionDeleteMany(...args),
    countDocuments: (...args: unknown[]) => mockSessionCountDocuments(...args),
  },
}));

vi.mock('../models/StudyPlan', () => ({
  StudyPlanModel: {
    deleteMany: (...args: unknown[]) => mockPlanDeleteMany(...args),
  },
}));

import {
  clearSampleDataForUser,
  loadSampleDataForUser,
} from '../services/sampleData.service';

describe('sampleData.service', () => {
  const userA = new mongoose.Types.ObjectId().toString();
  const sampleSubjId1 = new mongoose.Types.ObjectId();
  const sampleSubjId2 = new mongoose.Types.ObjectId();

  beforeEach(() => {
    vi.clearAllMocks();

    mockSubjectDeleteMany.mockResolvedValue({ deletedCount: 0 });
    mockAttendanceDeleteMany.mockResolvedValue({ deletedCount: 0 });
    mockTimetableDeleteMany.mockResolvedValue({ deletedCount: 0 });
    mockAssignmentDeleteMany.mockResolvedValue({ deletedCount: 0 });
    mockExamDeleteMany.mockResolvedValue({ deletedCount: 0 });
    mockSessionDeleteMany.mockResolvedValue({ deletedCount: 0 });
    mockPlanDeleteMany.mockResolvedValue({ deletedCount: 0 });
  });

  it('creates sample data tagged with isSample: true strictly for the requesting user', async () => {
    // 1st find() in clearSampleDataForUser -> none; 2nd find() for existing codes -> user already has CS201
    mockSubjectFind
      .mockReturnValueOnce({
        select: () => ({ lean: async () => [] }),
      })
      .mockReturnValueOnce({
        select: () => ({ lean: async () => [{ code: 'CS201' }] }),
      });

    mockSubjectInsertMany.mockImplementation(async (docs: Array<Record<string, unknown>>) =>
      docs.map((doc) => ({ ...doc, _id: new mongoose.Types.ObjectId() })),
    );
    mockAttendanceInsertMany.mockImplementation(async (docs: unknown[]) => docs);
    mockTimetableInsertMany.mockImplementation(async (docs: unknown[]) => docs);
    mockAssignmentInsertMany.mockImplementation(async (docs: unknown[]) => docs);
    mockExamInsertMany.mockImplementation(async (docs: unknown[]) => docs);
    mockSessionInsertMany.mockImplementation(async (docs: unknown[]) => docs);

    const summary = await loadSampleDataForUser(userA, 'Asia/Kolkata');

    expect(summary.hasSampleData).toBe(true);
    expect(summary.counts.subjects).toBe(5);
    expect(summary.counts.timetableSlots).toBe(17);
    expect(summary.counts.assignments).toBe(9);
    expect(summary.counts.exams).toBe(3);
    expect(summary.counts.studySessions).toBe(11);

    const insertedSubjects = mockSubjectInsertMany.mock.calls[0]?.[0] as Array<{
      userId: string;
      code: string;
      isSample: boolean;
    }>;
    expect(insertedSubjects).toHaveLength(5);
    expect(insertedSubjects.every((s) => s.userId === userA && s.isSample === true)).toBe(true);
    // Avoids colliding with existing CS201 subject
    expect(insertedSubjects[0]?.code).toBe('CS201-S');

    const insertedAssignments = mockAssignmentInsertMany.mock.calls[0]?.[0] as Array<{
      userId: string;
      isSample: boolean;
    }>;
    expect(insertedAssignments.every((a) => a.userId === userA && a.isSample === true)).toBe(true);
  });

  it('clears only sample data belonging to the requesting user', async () => {
    mockSubjectFind.mockReturnValueOnce({
      select: () => ({
        lean: async () => [{ _id: sampleSubjId1 }, { _id: sampleSubjId2 }],
      }),
    });
    mockSubjectDeleteMany.mockResolvedValueOnce({ deletedCount: 2 });
    mockAttendanceDeleteMany.mockResolvedValueOnce({ deletedCount: 20 });
    mockAssignmentDeleteMany.mockResolvedValueOnce({ deletedCount: 9 });
    mockTimetableDeleteMany.mockResolvedValueOnce({ deletedCount: 17 });
    mockExamDeleteMany.mockResolvedValueOnce({ deletedCount: 3 });
    mockSessionDeleteMany.mockResolvedValueOnce({ deletedCount: 11 });

    const result = await clearSampleDataForUser(userA);

    expect(result.cleared).toBe(true);
    expect(result.deleted.subjects).toBe(2);
    expect(result.deleted.assignments).toBe(9);

    expect(mockSubjectFind).toHaveBeenCalledWith({ userId: userA, isSample: true });
    expect(mockSubjectDeleteMany).toHaveBeenCalledWith({ userId: userA, isSample: true });

    const expectedRelatedFilter = {
      userId: userA,
      $or: [{ isSample: true }, { subjectId: { $in: [sampleSubjId1, sampleSubjId2] } }],
    };
    expect(mockAttendanceDeleteMany).toHaveBeenCalledWith(expectedRelatedFilter);
    expect(mockAssignmentDeleteMany).toHaveBeenCalledWith(expectedRelatedFilter);
    expect(mockTimetableDeleteMany).toHaveBeenCalledWith(expectedRelatedFilter);
    expect(mockExamDeleteMany).toHaveBeenCalledWith(expectedRelatedFilter);
    expect(mockSessionDeleteMany).toHaveBeenCalledWith(expectedRelatedFilter);
    expect(mockPlanDeleteMany).toHaveBeenCalledWith({
      userId: userA,
      $or: [
        { isSample: true },
        { 'blocks.subjectId': { $in: [sampleSubjId1, sampleSubjId2] } },
      ],
    });
  });

  it('scopes deletes to { userId, isSample: true } even when no sample subjects exist', async () => {
    mockSubjectFind.mockReturnValueOnce({
      select: () => ({ lean: async () => [] }),
    });

    await clearSampleDataForUser(userA);

    expect(mockSubjectDeleteMany).toHaveBeenCalledWith({ userId: userA, isSample: true });
    expect(mockAssignmentDeleteMany).toHaveBeenCalledWith({ userId: userA, isSample: true });
    expect(mockPlanDeleteMany).toHaveBeenCalledWith({ userId: userA, isSample: true });
  });
});
