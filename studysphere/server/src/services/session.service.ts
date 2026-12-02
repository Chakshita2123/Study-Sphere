import mongoose from 'mongoose';
import type { PaginationMeta } from '@shared/types/api';
import type {
  SessionAnalyticsDto,
  StudySessionDto,
  SubjectStudyBreakdown,
  WeeklyStudyDayPoint,
} from '@shared/types/domain';
import { StudySessionModel, toStudySessionDto } from '../models/StudySession';
import { SubjectModel } from '../models/Subject';
import { UserModel } from '../models/User';
import { ApiError } from '../utils/ApiError';
import { buildPaginationMeta } from '../utils/apiResponse';
import { getDateKeyInTimezone, shiftDateKey } from '../utils/timezone';
import type { CreateSessionInput, ListSessionsQuery } from '../validators/session.validator';

function formatDayLabel(dateKey: string): string {
  const [y = 1970, m = 1, d = 1] = dateKey.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
  }).format(utc);
}

export async function listStudySessions(
  userId: string,
  query: ListSessionsQuery,
): Promise<{ sessions: StudySessionDto[]; meta: PaginationMeta }> {
  const filter: Record<string, unknown> = { userId };

  if (query.subjectId) filter.subjectId = query.subjectId;
  if (query.source) filter.source = query.source;
  if (query.from || query.to) {
    const range: Record<string, string> = {};
    if (query.from) range.$gte = query.from;
    if (query.to) range.$lte = query.to;
    filter.dateKey = range;
  }

  const skip = (query.page - 1) * query.limit;

  const [docs, total] = await Promise.all([
    StudySessionModel.find(filter)
      .sort({ dateKey: -1, createdAt: -1 })
      .skip(skip)
      .limit(query.limit),
    StudySessionModel.countDocuments(filter),
  ]);

  return {
    sessions: docs.map(toStudySessionDto),
    meta: buildPaginationMeta(query.page, query.limit, total),
  };
}

export async function createStudySession(
  userId: string,
  timezone: string,
  input: CreateSessionInput,
): Promise<StudySessionDto> {
  const subjectExists = await SubjectModel.exists({ _id: input.subjectId, userId });
  if (!subjectExists) {
    throw ApiError.notFound('Subject not found', 'SUBJECT_NOT_FOUND');
  }

  const dateKey = input.dateKey ?? getDateKeyInTimezone(new Date(), timezone);

  const doc = await StudySessionModel.create({
    userId,
    subjectId: input.subjectId,
    durationMinutes: input.durationMinutes,
    dateKey,
    source: 'manual',
    note: input.note,
  });

  return toStudySessionDto(doc);
}

export async function deleteStudySession(
  userId: string,
  sessionId: string,
): Promise<{ deleted: true }> {
  const doc = await StudySessionModel.findOneAndDelete({ _id: sessionId, userId });
  if (!doc) {
    throw ApiError.notFound('Study session not found', 'SESSION_NOT_FOUND');
  }
  return { deleted: true };
}

export async function getSessionAnalytics(
  userId: string,
  timezone: string,
  days = 7,
): Promise<SessionAnalyticsDto> {
  const now = new Date();
  const todayKey = getDateKeyInTimezone(now, timezone);
  const startKey = shiftDateKey(todayKey, -(days - 1));
  const userObjectId = new mongoose.Types.ObjectId(userId);

  const [user, subjects, dailyAgg, subjectAgg, recentDates] = await Promise.all([
    UserModel.findById(userId).select('dailyStudyTargetHours').lean(),
    SubjectModel.find({ userId }).sort({ name: 1 }).lean(),
    StudySessionModel.aggregate<{ _id: string; totalMinutes: number }>([
      { $match: { userId: userObjectId, dateKey: { $gte: startKey, $lte: todayKey } } },
      { $group: { _id: '$dateKey', totalMinutes: { $sum: '$durationMinutes' } } },
    ]),
    StudySessionModel.aggregate<{ _id: mongoose.Types.ObjectId; totalMinutes: number }>([
      { $match: { userId: userObjectId, dateKey: { $gte: startKey, $lte: todayKey } } },
      { $group: { _id: '$subjectId', totalMinutes: { $sum: '$durationMinutes' } } },
    ]),
    StudySessionModel.distinct('dateKey', {
      userId: userObjectId,
      dateKey: { $gte: shiftDateKey(todayKey, -60), $lte: todayKey },
    }),
  ]);

  const minutesByDate = new Map(dailyAgg.map((r) => [r._id, r.totalMinutes]));
  const dailySeries: WeeklyStudyDayPoint[] = [];
  let totalMinutes = 0;

  for (let offset = -(days - 1); offset <= 0; offset += 1) {
    const key = shiftDateKey(todayKey, offset);
    const mins = minutesByDate.get(key) ?? 0;
    totalMinutes += mins;
    dailySeries.push({
      dateKey: key,
      label: formatDayLabel(key),
      minutes: mins,
      hours: Math.round((mins / 60) * 100) / 100,
    });
  }

  const minutesBySubject = new Map(
    subjectAgg.map((r) => [r._id.toString(), r.totalMinutes]),
  );

  const perSubject: SubjectStudyBreakdown[] = subjects
    .map((subj) => {
      const mins = minutesBySubject.get(subj._id.toString()) ?? 0;
      return {
        subjectId: subj._id.toString(),
        subjectName: subj.name,
        subjectCode: subj.code,
        color: subj.color,
        minutes: mins,
        hours: Math.round((mins / 60) * 100) / 100,
        weeklyTargetHours: subj.weeklyStudyTargetHours,
      };
    })
    .sort((a, b) => b.minutes - a.minutes);

  // Calculate consecutive study streak ending today (or yesterday if nothing logged today yet)
  const activeDates = new Set(recentDates);
  let streakDays = 0;
  let cursorKey = activeDates.has(todayKey) ? todayKey : shiftDateKey(todayKey, -1);
  while (activeDates.has(cursorKey) && streakDays < 60) {
    streakDays += 1;
    cursorKey = shiftDateKey(cursorKey, -1);
  }

  const todayMinutes = minutesByDate.get(todayKey) ?? 0;

  return {
    days,
    totalMinutes,
    totalHours: Math.round((totalMinutes / 60) * 100) / 100,
    todayHours: Math.round((todayMinutes / 60) * 100) / 100,
    dailyTargetHours: user?.dailyStudyTargetHours ?? 4,
    streakDays,
    dailySeries,
    perSubject,
  };
}
