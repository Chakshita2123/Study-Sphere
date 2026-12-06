import mongoose from 'mongoose';
import type { SampleDataSummaryDto } from '@shared/types/domain';
import { AssignmentModel } from '../models/Assignment';
import { AttendanceModel } from '../models/Attendance';
import { ExamModel } from '../models/Exam';
import { StudyPlanModel } from '../models/StudyPlan';
import { StudySessionModel } from '../models/StudySession';
import { SubjectModel } from '../models/Subject';
import { TimetableModel } from '../models/Timetable';
import { getDateKeyInTimezone, getZonedParts, shiftDateKey } from '../utils/timezone';

export interface GenerateSampleDataOptions {
  timeZone?: string;
  isSample?: boolean;
  now?: Date;
}

export interface ClearSampleDataResult {
  cleared: true;
  deleted: SampleDataSummaryDto['counts'];
}

function buildStatuses(presentCount: number, absentCount: number): Array<'present' | 'absent'> {
  const total = presentCount + absentCount;
  const list: Array<'present' | 'absent'> = [];
  let pLeft = presentCount;
  let aLeft = absentCount;
  for (let i = 0; i < total; i += 1) {
    const targetRatio = pLeft / (pLeft + aLeft);
    if (aLeft === 0 || (pLeft > 0 && (i % 4 !== 2 || targetRatio > 0.85))) {
      list.push('present');
      pLeft -= 1;
    } else {
      list.push('absent');
      aLeft -= 1;
    }
  }
  return list;
}

function buildDateInTimezone(
  baseDateKey: string,
  offsetDays: number,
  hh: number,
  mm: number,
  timeZone: string,
): Date {
  const targetKey = shiftDateKey(baseDateKey, offsetDays);
  const [y = 2026, m = 1, d = 1] = targetKey.split('-').map(Number);
  const targetUtcAsLocal = Date.UTC(y, m - 1, d, hh, mm, 0, 0);
  const parts = getZonedParts(new Date(targetUtcAsLocal), timeZone);
  const renderedAsUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    0,
    0,
  );
  const offsetMs = renderedAsUtc - targetUtcAsLocal;
  return new Date(targetUtcAsLocal - offsetMs);
}

function resolveUniqueSubjectCode(baseCode: string, usedCodes: Set<string>): string {
  const normalized = baseCode.toUpperCase();
  if (!usedCodes.has(normalized)) {
    usedCodes.add(normalized);
    return normalized;
  }

  for (let i = 1; i <= 50; i += 1) {
    const suffix = i === 1 ? '-S' : `-S${i}`;
    const candidate = `${normalized.slice(0, 20 - suffix.length)}${suffix}`;
    if (!usedCodes.has(candidate)) {
      usedCodes.add(candidate);
      return candidate;
    }
  }

  return `${normalized.slice(0, 12)}-${Date.now().toString(36).slice(-6).toUpperCase()}`;
}

/**
 * Generates realistic subjects, attendance history, timetable slots,
 * assignments, exams, and study sessions strictly for `userId`.
 * Reused by both the CLI demo seed script and in-app "Load sample data".
 */
export async function generateSampleDataForUser(
  userId: string | mongoose.Types.ObjectId,
  options: GenerateSampleDataOptions = {},
): Promise<SampleDataSummaryDto> {
  const timeZone = options.timeZone ?? 'Asia/Kolkata';
  const isSample = options.isSample ?? true;
  const now = options.now ?? new Date();
  const todayKey = getDateKeyInTimezone(now, timeZone);

  const existingSubjects = await SubjectModel.find({ userId }).select('code').lean();
  const usedCodes = new Set(existingSubjects.map((s) => s.code.toUpperCase()));

  const subjectTemplates = [
    {
      name: 'Data Structures',
      code: 'CS201',
      color: '#4F46E5',
      difficulty: 4 as const,
      attendanceTarget: 75,
      weeklyStudyTargetHours: 5,
    },
    {
      name: 'Database Management Systems',
      code: 'CS301',
      color: '#0EA5E9',
      difficulty: 4 as const,
      attendanceTarget: 75,
      weeklyStudyTargetHours: 4.5,
    },
    {
      name: 'Computer Networks',
      code: 'CS302',
      color: '#14B8A6',
      difficulty: 4 as const,
      attendanceTarget: 75,
      weeklyStudyTargetHours: 4,
    },
    {
      name: 'Artificial Intelligence',
      code: 'CS304',
      color: '#8B5CF6',
      difficulty: 5 as const,
      attendanceTarget: 75,
      weeklyStudyTargetHours: 4,
    },
    {
      name: 'Mathematics-III',
      code: 'MA201',
      color: '#F59E0B',
      difficulty: 3 as const,
      attendanceTarget: 80,
      weeklyStudyTargetHours: 3.5,
    },
  ];

  // 1. 5 Subjects with distinct difficulty levels and attendance targets
  const subjects = await SubjectModel.insertMany(
    subjectTemplates.map((tpl) => ({
      userId,
      name: tpl.name,
      code: resolveUniqueSubjectCode(tpl.code, usedCodes),
      color: tpl.color,
      difficulty: tpl.difficulty,
      attendanceTarget: tpl.attendanceTarget,
      weeklyStudyTargetHours: tpl.weeklyStudyTargetHours,
      isSample,
    })),
  );

  const [ds, dbms, cn, ai, math3] = subjects;
  if (!ds || !dbms || !cn || !ai || !math3) {
    throw new Error('Failed to generate sample subjects');
  }

  // 2. 6 weeks of attendance history telling a clear story:
  // - Data Structures: 22/25 = 88% (safe, can miss 4)
  // - DBMS:            19/25 = 76% (borderline vs 75%, within 3% of target)
  // - Comp Networks:   17/25 = 68% (danger vs 75%, must attend next 6)
  // - AI:              21/25 = 84% (safe vs 75%, can miss 3)
  // - Math-III:        17/20 = 85% (safe vs 80%, can miss 1)
  const attendanceConfigs = [
    { subjectId: ds._id, statuses: buildStatuses(22, 3), dayStep: 1 },
    { subjectId: dbms._id, statuses: buildStatuses(19, 6), dayStep: 1 },
    { subjectId: cn._id, statuses: buildStatuses(17, 8), dayStep: 1 },
    { subjectId: ai._id, statuses: buildStatuses(21, 4), dayStep: 1 },
    { subjectId: math3._id, statuses: buildStatuses(17, 3), dayStep: 2 },
  ];

  const attendanceDocs = attendanceConfigs.flatMap(({ subjectId, statuses, dayStep }, subjIdx) => {
    const startOffset = -42 + subjIdx;
    return statuses.map((status, idx) => ({
      userId,
      subjectId,
      dateKey: shiftDateKey(todayKey, Math.min(-1, startOffset + idx * dayStep)),
      slot: String((idx % 2) + 1),
      status,
      isSample,
    }));
  });

  const seenAttendance = new Set<string>();
  const uniqueAttendanceDocs = attendanceDocs.filter((doc) => {
    const key = `${doc.subjectId.toString()}|${doc.dateKey}|${doc.slot}`;
    if (seenAttendance.has(key)) return false;
    seenAttendance.add(key);
    return true;
  });
  await AttendanceModel.insertMany(uniqueAttendanceDocs);

  // 3. Weekly Timetable (Mon-Sat, lectures + labs, zero overlaps)
  const timetableSlots = [
    // Monday (1)
    { userId, subjectId: ds._id, dayOfWeek: 1 as const, startTime: '09:00', endTime: '10:00', room: 'Turing-101', type: 'lecture' as const, isSample },
    { userId, subjectId: dbms._id, dayOfWeek: 1 as const, startTime: '10:15', endTime: '11:15', room: 'Newton-204', type: 'lecture' as const, isSample },
    { userId, subjectId: ai._id, dayOfWeek: 1 as const, startTime: '14:00', endTime: '16:00', room: 'AI-Lab 2', type: 'lab' as const, isSample },
    // Tuesday (2)
    { userId, subjectId: cn._id, dayOfWeek: 2 as const, startTime: '09:00', endTime: '10:00', room: 'Turing-202', type: 'lecture' as const, isSample },
    { userId, subjectId: math3._id, dayOfWeek: 2 as const, startTime: '11:00', endTime: '12:00', room: 'Euler-105', type: 'tutorial' as const, isSample },
    { userId, subjectId: dbms._id, dayOfWeek: 2 as const, startTime: '14:30', endTime: '16:30', room: 'DB-Lab 1', type: 'lab' as const, isSample },
    // Wednesday (3)
    { userId, subjectId: ai._id, dayOfWeek: 3 as const, startTime: '09:30', endTime: '10:30', room: 'Turing-101', type: 'lecture' as const, isSample },
    { userId, subjectId: ds._id, dayOfWeek: 3 as const, startTime: '11:00', endTime: '13:00', room: 'DSA-Lab 3', type: 'lab' as const, isSample },
    { userId, subjectId: math3._id, dayOfWeek: 3 as const, startTime: '15:00', endTime: '16:00', room: 'Euler-105', type: 'lecture' as const, isSample },
    // Thursday (4)
    { userId, subjectId: cn._id, dayOfWeek: 4 as const, startTime: '09:00', endTime: '11:00', room: 'Net-Lab 1', type: 'lab' as const, isSample },
    { userId, subjectId: dbms._id, dayOfWeek: 4 as const, startTime: '11:30', endTime: '12:30', room: 'Newton-204', type: 'lecture' as const, isSample },
    { userId, subjectId: ai._id, dayOfWeek: 4 as const, startTime: '14:00', endTime: '15:00', room: 'Turing-101', type: 'lecture' as const, isSample },
    // Friday (5)
    { userId, subjectId: math3._id, dayOfWeek: 5 as const, startTime: '09:00', endTime: '10:00', room: 'Euler-105', type: 'lecture' as const, isSample },
    { userId, subjectId: ds._id, dayOfWeek: 5 as const, startTime: '10:15', endTime: '11:15', room: 'Turing-101', type: 'lecture' as const, isSample },
    { userId, subjectId: cn._id, dayOfWeek: 5 as const, startTime: '13:30', endTime: '14:30', room: 'Turing-202', type: 'lecture' as const, isSample },
    // Saturday (6)
    { userId, subjectId: ds._id, dayOfWeek: 6 as const, startTime: '10:00', endTime: '11:00', room: 'Tutorial-A', type: 'tutorial' as const, isSample },
    { userId, subjectId: dbms._id, dayOfWeek: 6 as const, startTime: '11:15', endTime: '12:15', room: 'Tutorial-B', type: 'tutorial' as const, isSample },
  ];
  await TimetableModel.insertMany(timetableSlots);

  const dateAt = (offsetDays: number, hh = 23, mm = 59) =>
    buildDateInTimezone(todayKey, offsetDays, hh, mm, timeZone);

  // 4. 9 Assignments: 1 overdue, 1 due today, 4 due this week, 2 later, 1 completed
  const assignments = await AssignmentModel.insertMany([
    {
      userId,
      subjectId: cn._id,
      title: 'TCP Reno Congestion Window Lab Report',
      description: 'Plot cwnd vs RTT from ns-3 trace and analyze fast recovery.',
      dueDate: dateAt(-1, 23, 59),
      priority: 'high',
      status: 'in_progress',
      estimatedHours: 1.5,
      isSample,
    },
    {
      userId,
      subjectId: dbms._id,
      title: 'B+ Tree Insertion & Deletion Worksheet',
      description: 'Trace order-4 B+ tree splits and merges for 12 keys.',
      dueDate: dateAt(0, 23, 59),
      priority: 'high',
      status: 'todo',
      estimatedHours: 1.5,
      isSample,
    },
    {
      userId,
      subjectId: ai._id,
      title: 'A* Heuristic Search Implementation',
      description: 'Compare Manhattan and Misplaced Tiles heuristics on 8-puzzle.',
      dueDate: dateAt(1, 23, 59),
      priority: 'high',
      status: 'in_progress',
      estimatedHours: 2.5,
      isSample,
    },
    {
      userId,
      subjectId: ds._id,
      title: 'AVL & Red-Black Tree Rotations Set',
      description: 'Balance proof + dry run on insertion sequence.',
      dueDate: dateAt(3, 18, 0),
      priority: 'medium',
      status: 'todo',
      estimatedHours: 2,
      isSample,
    },
    {
      userId,
      subjectId: math3._id,
      title: 'Laplace Transforms Problem Sheet 4',
      description: 'Solve inverse Laplace and ODE initial value problems.',
      dueDate: dateAt(5, 18, 0),
      priority: 'medium',
      status: 'todo',
      estimatedHours: 1.5,
      isSample,
    },
    {
      userId,
      subjectId: cn._id,
      title: 'Subnetting & CIDR Routing Table Design',
      description: 'Design VLSM subnets for a 4-department campus topology.',
      dueDate: dateAt(6, 23, 59),
      priority: 'medium',
      status: 'todo',
      estimatedHours: 1,
      isSample,
    },
    {
      userId,
      subjectId: ai._id,
      title: 'Minimax & Alpha-Beta Pruning Trace',
      description: 'Annotate pruned branches on depth-4 game tree.',
      dueDate: dateAt(10, 23, 59),
      priority: 'low',
      status: 'todo',
      estimatedHours: 1,
      isSample,
    },
    {
      userId,
      subjectId: dbms._id,
      title: 'Conflict Serializability & 2PL Case Study',
      description: 'Draw precedence graphs for 6 interleaved schedules.',
      dueDate: dateAt(14, 23, 59),
      priority: 'low',
      status: 'todo',
      estimatedHours: 1,
      isSample,
    },
    {
      userId,
      subjectId: ds._id,
      title: 'Dijkstra & Bellman-Ford Lab',
      description: 'Completed shortest-path benchmark in C++.',
      dueDate: dateAt(-3, 23, 59),
      priority: 'medium',
      status: 'completed',
      estimatedHours: 1.5,
      completedAt: dateAt(-3, 19, 0),
      isSample,
    },
  ]);

  // 5. 3 Exams: quiz (+4d), midsem (+12d), endsem (+35d)
  const exams = await ExamModel.insertMany([
    {
      userId,
      subjectId: cn._id,
      title: 'Network Layer & Routing Quiz',
      date: dateAt(4, 10, 0),
      startTime: '10:00',
      type: 'quiz',
      weightage: 15,
      isSample,
    },
    {
      userId,
      subjectId: dbms._id,
      title: 'DBMS Mid-Semester Exam',
      date: dateAt(12, 9, 30),
      startTime: '09:30',
      type: 'midsem',
      weightage: 30,
      isSample,
    },
    {
      userId,
      subjectId: ai._id,
      title: 'Artificial Intelligence End-Semester Exam',
      date: dateAt(35, 9, 30),
      startTime: '09:30',
      type: 'endsem',
      weightage: 50,
      isSample,
    },
  ]);

  // 6. 2 weeks of study sessions (uneven pattern, 5-day active streak: days -4..0)
  const sessions = await StudySessionModel.insertMany([
    {
      userId,
      subjectId: ds._id,
      startedAt: dateAt(-13, 19, 0),
      durationMinutes: 90,
      dateKey: shiftDateKey(todayKey, -13),
      source: 'manual',
      note: 'Trees & recursion drills',
      isSample,
    },
    {
      userId,
      subjectId: math3._id,
      startedAt: dateAt(-12, 20, 0),
      durationMinutes: 60,
      dateKey: shiftDateKey(todayKey, -12),
      source: 'manual',
      note: 'Fourier series practice',
      isSample,
    },
    {
      userId,
      subjectId: dbms._id,
      startedAt: dateAt(-10, 18, 30),
      durationMinutes: 105,
      dateKey: shiftDateKey(todayKey, -10),
      source: 'plan',
      note: 'BCNF & FD closure proofs',
      isSample,
    },
    {
      userId,
      subjectId: ai._id,
      startedAt: dateAt(-8, 21, 0),
      durationMinutes: 75,
      dateKey: shiftDateKey(todayKey, -8),
      source: 'manual',
      note: 'Uninformed vs informed search',
      isSample,
    },
    {
      userId,
      subjectId: cn._id,
      startedAt: dateAt(-7, 17, 30),
      durationMinutes: 50,
      dateKey: shiftDateKey(todayKey, -7),
      source: 'plan',
      note: 'Sliding window numericals',
      isSample,
    },
    {
      userId,
      subjectId: ds._id,
      startedAt: dateAt(-4, 18, 0),
      durationMinutes: 90,
      dateKey: shiftDateKey(todayKey, -4),
      source: 'plan',
      note: 'Graph traversal implementations',
      isSample,
    },
    {
      userId,
      subjectId: dbms._id,
      startedAt: dateAt(-3, 19, 30),
      durationMinutes: 60,
      dateKey: shiftDateKey(todayKey, -3),
      source: 'manual',
      note: 'SQL nested queries & joins',
      isSample,
    },
    {
      userId,
      subjectId: cn._id,
      startedAt: dateAt(-2, 16, 0),
      durationMinutes: 120,
      dateKey: shiftDateKey(todayKey, -2),
      source: 'plan',
      note: 'TCP congestion control trace',
      isSample,
    },
    {
      userId,
      subjectId: ai._id,
      startedAt: dateAt(-2, 20, 0),
      durationMinutes: 45,
      dateKey: shiftDateKey(todayKey, -2),
      source: 'manual',
      note: 'A* admissibility proof',
      isSample,
    },
    {
      userId,
      subjectId: math3._id,
      startedAt: dateAt(-1, 18, 15),
      durationMinutes: 75,
      dateKey: shiftDateKey(todayKey, -1),
      source: 'plan',
      note: 'Laplace transform properties',
      isSample,
    },
    {
      userId,
      subjectId: ds._id,
      startedAt: dateAt(0, 8, 30),
      durationMinutes: 45,
      dateKey: todayKey,
      source: 'manual',
      note: 'Morning heap & priority queue warmup',
      isSample,
    },
  ]);

  return {
    hasSampleData: isSample,
    counts: {
      subjects: subjects.length,
      attendanceRecords: uniqueAttendanceDocs.length,
      timetableSlots: timetableSlots.length,
      assignments: assignments.length,
      exams: exams.length,
      studySessions: sessions.length,
    },
  };
}

/**
 * Replaces any existing sample data for the given user and loads fresh sample records
 * tagged with `isSample: true`. Never affects other users or real user records.
 */
export async function loadSampleDataForUser(
  userId: string,
  timeZone: string,
): Promise<SampleDataSummaryDto> {
  await clearSampleDataForUser(userId);
  return generateSampleDataForUser(userId, { timeZone, isSample: true });
}

/**
 * Deletes only sample data belonging to `userId`. Never touches other users or
 * real user-created records.
 */
export async function clearSampleDataForUser(userId: string): Promise<ClearSampleDataResult> {
  const sampleSubjects = await SubjectModel.find({ userId, isSample: true })
    .select('_id')
    .lean();
  const sampleSubjectIds = sampleSubjects.map((s) => s._id);

  const relatedFilter =
    sampleSubjectIds.length > 0
      ? { userId, $or: [{ isSample: true }, { subjectId: { $in: sampleSubjectIds } }] }
      : { userId, isSample: true };

  const planFilter =
    sampleSubjectIds.length > 0
      ? { userId, $or: [{ isSample: true }, { 'blocks.subjectId': { $in: sampleSubjectIds } }] }
      : { userId, isSample: true };

  const [
    attendanceRes,
    assignmentRes,
    timetableRes,
    examRes,
    sessionRes,
    ,
    subjectRes,
  ] = await Promise.all([
    AttendanceModel.deleteMany(relatedFilter),
    AssignmentModel.deleteMany(relatedFilter),
    TimetableModel.deleteMany(relatedFilter),
    ExamModel.deleteMany(relatedFilter),
    StudySessionModel.deleteMany(relatedFilter),
    StudyPlanModel.deleteMany(planFilter),
    SubjectModel.deleteMany({ userId, isSample: true }),
  ]);

  return {
    cleared: true,
    deleted: {
      subjects: subjectRes.deletedCount ?? 0,
      attendanceRecords: attendanceRes.deletedCount ?? 0,
      timetableSlots: timetableRes.deletedCount ?? 0,
      assignments: assignmentRes.deletedCount ?? 0,
      exams: examRes.deletedCount ?? 0,
      studySessions: sessionRes.deletedCount ?? 0,
    },
  };
}

export async function getSampleDataStatus(userId: string): Promise<SampleDataSummaryDto> {
  const [subjects, attendanceRecords, timetableSlots, assignments, exams, studySessions] =
    await Promise.all([
      SubjectModel.countDocuments({ userId, isSample: true }),
      AttendanceModel.countDocuments({ userId, isSample: true }),
      TimetableModel.countDocuments({ userId, isSample: true }),
      AssignmentModel.countDocuments({ userId, isSample: true }),
      ExamModel.countDocuments({ userId, isSample: true }),
      StudySessionModel.countDocuments({ userId, isSample: true }),
    ]);

  const hasSampleData =
    subjects > 0 ||
    attendanceRecords > 0 ||
    timetableSlots > 0 ||
    assignments > 0 ||
    exams > 0 ||
    studySessions > 0;

  return {
    hasSampleData,
    counts: {
      subjects,
      attendanceRecords,
      timetableSlots,
      assignments,
      exams,
      studySessions,
    },
  };
}
