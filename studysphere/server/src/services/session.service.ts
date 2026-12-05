import mongoose from 'mongoose';
import type { PaginationMeta } from '@shared/types/api';
import type {
  SessionAnalyticsDto,
  StudySessionDto,
} from '@shared/types/domain';
import { StudyPlanModel } from '../models/StudyPlan';
import { StudySessionModel, toStudySessionDto } from '../models/StudySession';
import { SubjectModel } from '../models/Subject';
import { UserModel } from '../models/User';
import { ApiError } from '../utils/ApiError';
import { buildPaginationMeta } from '../utils/apiResponse';
import { getDateKeyInTimezone, shiftDateKey } from '../utils/timezone';
import type { CreateSessionInput, ListSessionsQuery } from '../validators/session.validator';
import { buildSessionAnalytics } from './sessionAnalytics.pure';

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

  const now = new Date();
  const todayKey = getDateKeyInTimezone(now, timezone);
  const dateKey =
    input.dateKey ??
    (input.startedAt ? getDateKeyInTimezone(input.startedAt, timezone) : todayKey);
  const startedAt =
    input.startedAt ??
    (dateKey === todayKey ? now : new Date(`${dateKey}T06:30:00.000Z`));

  const doc = await StudySessionModel.create({
    userId,
    subjectId: input.subjectId,
    startedAt,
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
  await StudyPlanModel.updateMany(
    { userId, 'blocks.sessionId': doc._id },
    { $unset: { 'blocks.$.sessionId': '' } },
  );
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

  const [user, subjects, windowSessions, recentDates] = await Promise.all([
    UserModel.findById(userId).select('dailyStudyTargetHours').lean(),
    SubjectModel.find({ userId }).sort({ name: 1 }).lean(),
    StudySessionModel.find({
      userId: userObjectId,
      dateKey: { $gte: startKey, $lte: todayKey },
    })
      .select('subjectId durationMinutes dateKey startedAt')
      .lean(),
    StudySessionModel.distinct('dateKey', {
      userId: userObjectId,
      dateKey: { $gte: shiftDateKey(todayKey, -365), $lte: todayKey },
    }),
  ]);

  return buildSessionAnalytics({
    sessions: windowSessions.map((s) => ({
      subjectId: s.subjectId.toString(),
      durationMinutes: s.durationMinutes,
      dateKey: s.dateKey,
      startedAt: s.startedAt,
    })),
    subjects: subjects.map((subj) => ({
      id: subj._id.toString(),
      name: subj.name,
      code: subj.code,
      color: subj.color,
      weeklyStudyTargetHours: subj.weeklyStudyTargetHours,
    })),
    todayKey,
    timeZone: timezone,
    days,
    dailyTargetHours: user?.dailyStudyTargetHours ?? 4,
    historicalActiveDateKeys: recentDates,
  });
}
