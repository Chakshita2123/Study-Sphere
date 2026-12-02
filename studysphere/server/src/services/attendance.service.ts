import mongoose from 'mongoose';
import type { PaginationMeta } from '@shared/types/api';
import type { AttendanceRecordDto, SubjectAttendanceSummary } from '@shared/types/domain';
import { AttendanceModel, toAttendanceDto } from '../models/Attendance';
import { SubjectModel } from '../models/Subject';
import { ApiError } from '../utils/ApiError';
import { buildPaginationMeta } from '../utils/apiResponse';
import { calculateAttendanceMetrics } from '../utils/attendanceCalculator';
import { getDateKeyInTimezone } from '../utils/timezone';
import type {
  CreateAttendanceInput,
  ListAttendanceQuery,
  UpdateAttendanceInput,
} from '../validators/attendance.validator';

export interface AttendanceSummaryResponse {
  overall: {
    attended: number;
    totalHeld: number;
    percentage: number;
    subjectsBelowTarget: number;
  };
  subjects: SubjectAttendanceSummary[];
}

export async function getAttendanceSummary(userId: string): Promise<AttendanceSummaryResponse> {
  const userObjectId = new mongoose.Types.ObjectId(userId);

  const [subjects, aggregated] = await Promise.all([
    SubjectModel.find({ userId }).sort({ name: 1 }).lean(),
    AttendanceModel.aggregate<{
      _id: { subjectId: mongoose.Types.ObjectId; status: 'present' | 'absent' | 'cancelled' };
      count: number;
    }>([
      { $match: { userId: userObjectId } },
      {
        $group: {
          _id: { subjectId: '$subjectId', status: '$status' },
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  const countsMap = new Map<string, { present: number; absent: number }>();
  for (const row of aggregated) {
    const sid = row._id.subjectId.toString();
    const current = countsMap.get(sid) ?? { present: 0, absent: 0 };
    if (row._id.status === 'present') current.present += row.count;
    if (row._id.status === 'absent') current.absent += row.count;
    countsMap.set(sid, current);
  }

  let overallAttended = 0;
  let overallTotalHeld = 0;
  let subjectsBelowTarget = 0;

  const subjectSummaries: SubjectAttendanceSummary[] = subjects.map((subject) => {
    const sid = subject._id.toString();
    const counts = countsMap.get(sid) ?? { present: 0, absent: 0 };
    const totalHeld = counts.present + counts.absent;

    const metrics = calculateAttendanceMetrics({
      attended: counts.present,
      totalHeld,
      targetPercentage: subject.attendanceTarget,
    });

    overallAttended += metrics.attended;
    overallTotalHeld += metrics.totalHeld;
    if (metrics.isBelowTarget) {
      subjectsBelowTarget += 1;
    }

    return {
      subjectId: sid,
      subjectName: subject.name,
      subjectCode: subject.code,
      color: subject.color,
      targetPercentage: metrics.targetPercentage,
      attended: metrics.attended,
      totalHeld: metrics.totalHeld,
      percentage: metrics.percentage,
      classesCanMiss: metrics.classesCanMiss,
      classesMustAttend: metrics.classesMustAttend,
      isBelowTarget: metrics.isBelowTarget,
    };
  });

  const overallPercentage =
    overallTotalHeld === 0
      ? 0
      : Math.round((overallAttended / overallTotalHeld) * 100 * 100) / 100;

  return {
    overall: {
      attended: overallAttended,
      totalHeld: overallTotalHeld,
      percentage: overallPercentage,
      subjectsBelowTarget,
    },
    subjects: subjectSummaries,
  };
}

export async function listAttendanceRecords(
  userId: string,
  query: ListAttendanceQuery,
): Promise<{ records: AttendanceRecordDto[]; meta: PaginationMeta }> {
  const filter: Record<string, unknown> = { userId };

  if (query.subjectId) filter.subjectId = query.subjectId;
  if (query.status) filter.status = query.status;
  if (query.from || query.to) {
    const dateFilter: Record<string, string> = {};
    if (query.from) dateFilter.$gte = query.from;
    if (query.to) dateFilter.$lte = query.to;
    filter.dateKey = dateFilter;
  }

  const skip = (query.page - 1) * query.limit;

  const [docs, total] = await Promise.all([
    AttendanceModel.find(filter)
      .sort({ dateKey: -1, createdAt: -1 })
      .skip(skip)
      .limit(query.limit),
    AttendanceModel.countDocuments(filter),
  ]);

  return {
    records: docs.map(toAttendanceDto),
    meta: buildPaginationMeta(query.page, query.limit, total),
  };
}

export async function createAttendanceRecord(
  userId: string,
  timezone: string,
  input: CreateAttendanceInput,
): Promise<AttendanceRecordDto> {
  const subjectExists = await SubjectModel.exists({ _id: input.subjectId, userId });
  if (!subjectExists) {
    throw ApiError.notFound('Subject not found', 'SUBJECT_NOT_FOUND');
  }

  const dateKey = input.dateKey ?? getDateKeyInTimezone(new Date(), timezone);
  let slot = input.slot;

  if (slot === 'auto') {
    const existingSlots = await AttendanceModel.find({
      userId,
      subjectId: input.subjectId,
      dateKey,
    })
      .select('slot')
      .lean();
    const used = new Set(existingSlots.map((item) => item.slot));
    let next = 1;
    while (used.has(String(next))) {
      next += 1;
    }
    slot = String(next);
  }

  try {
    const doc = await AttendanceModel.create({
      userId,
      subjectId: input.subjectId,
      dateKey,
      slot,
      status: input.status,
      note: input.note,
    });
    return toAttendanceDto(doc);
  } catch (err) {
    if (
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code?: unknown }).code === 11000
    ) {
      throw ApiError.conflict(
        `Attendance for this subject on ${dateKey} (slot ${slot}) is already logged`,
        'DUPLICATE_ATTENDANCE',
      );
    }
    throw err;
  }
}

export async function updateAttendanceRecord(
  userId: string,
  attendanceId: string,
  input: UpdateAttendanceInput,
): Promise<AttendanceRecordDto> {
  const doc = await AttendanceModel.findOneAndUpdate(
    { _id: attendanceId, userId },
    { $set: input },
    { new: true, runValidators: true },
  );

  if (!doc) {
    throw ApiError.notFound('Attendance record not found', 'ATTENDANCE_NOT_FOUND');
  }

  return toAttendanceDto(doc);
}

export async function deleteAttendanceRecord(
  userId: string,
  attendanceId: string,
): Promise<{ deleted: true }> {
  const doc = await AttendanceModel.findOneAndDelete({ _id: attendanceId, userId });
  if (!doc) {
    throw ApiError.notFound('Attendance record not found', 'ATTENDANCE_NOT_FOUND');
  }
  return { deleted: true };
}
