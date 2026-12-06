import mongoose from 'mongoose';
import type { PaginationMeta } from '@shared/types/api';
import type {
  SessionAnalyticsDto,
  StudySessionDto,
} from '@shared/types/domain';
import { FocusInterruptionModel } from '../models/FocusInterruption';
import { StudyPlanModel } from '../models/StudyPlan';
import { StudySessionModel, toStudySessionDto } from '../models/StudySession';
import { SubjectModel } from '../models/Subject';
import { UserModel } from '../models/User';
import { ApiError } from '../utils/ApiError';
import { buildPaginationMeta } from '../utils/apiResponse';
import { getDateKeyInTimezone, shiftDateKey } from '../utils/timezone';
import type {
  CreateInterruptionInput,
  CreateSessionInput,
  ListSessionsQuery,
} from '../validators/session.validator';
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

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === 11000
  );
}

export async function createStudySession(
  userId: string,
  timezone: string,
  input: CreateSessionInput,
): Promise<StudySessionDto> {
  const source = input.source ?? 'manual';

  if (input.clientRoundId) {
    const existing = await StudySessionModel.findOne({
      userId,
      clientRoundId: input.clientRoundId,
    });
    if (existing) {
      return toStudySessionDto(existing);
    }
  }

  if (input.subjectId) {
    const subjectExists = await SubjectModel.exists({ _id: input.subjectId, userId });
    if (!subjectExists) {
      throw ApiError.notFound('Subject not found', 'SUBJECT_NOT_FOUND');
    }
  } else if (source === 'manual') {
    throw ApiError.badRequest('Subject is required for manual study sessions');
  }

  const now = new Date();
  const todayKey = getDateKeyInTimezone(now, timezone);
  const dateKey =
    input.dateKey ??
    (input.startedAt ? getDateKeyInTimezone(input.startedAt, timezone) : todayKey);
  const startedAt =
    input.startedAt ??
    (dateKey === todayKey ? now : new Date(`${dateKey}T06:30:00.000Z`));

  let doc;
  try {
    doc = await StudySessionModel.create({
      userId,
      ...(input.subjectId ? { subjectId: input.subjectId } : {}),
      startedAt,
      durationMinutes: input.durationMinutes,
      dateKey,
      source,
      ...(input.clientRoundId ? { clientRoundId: input.clientRoundId } : {}),
      ...(input.planId ? { planId: input.planId } : {}),
      ...(input.planBlockId ? { planBlockId: input.planBlockId } : {}),
      note: input.note,
    });
  } catch (error) {
    if (input.clientRoundId && isDuplicateKeyError(error)) {
      const existing = await StudySessionModel.findOne({
        userId,
        clientRoundId: input.clientRoundId,
      });
      if (existing) {
        return toStudySessionDto(existing);
      }
    }
    throw error;
  }

  // Link session to the Plan My Day block without changing block status (user confirms separately)
  if (input.planId && input.planBlockId) {
    await StudyPlanModel.updateOne(
      {
        _id: input.planId,
        userId,
        'blocks.blockId': input.planBlockId,
      },
      {
        $set: { 'blocks.$.sessionId': doc._id },
      },
    );
  }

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

export async function recordFocusInterruption(
  userId: string,
  timezone: string,
  input: CreateInterruptionInput,
): Promise<{
  id: string;
  dateKey: string;
  elapsedMinutes: number;
  reason: string;
}> {
  const existing = await FocusInterruptionModel.findOne({
    userId,
    clientRoundId: input.clientRoundId,
  });
  if (existing) {
    return {
      id: existing._id.toString(),
      dateKey: existing.dateKey,
      elapsedMinutes: existing.elapsedMinutes,
      reason: existing.reason,
    };
  }

  if (input.subjectId) {
    const subjectExists = await SubjectModel.exists({ _id: input.subjectId, userId });
    if (!subjectExists) {
      throw ApiError.notFound('Subject not found', 'SUBJECT_NOT_FOUND');
    }
  }

  const dateKey = input.dateKey ?? getDateKeyInTimezone(new Date(), timezone);

  try {
    const doc = await FocusInterruptionModel.create({
      userId,
      ...(input.subjectId ? { subjectId: input.subjectId } : {}),
      dateKey,
      elapsedMinutes: input.elapsedMinutes,
      reason: input.reason,
      clientRoundId: input.clientRoundId,
    });
    return {
      id: doc._id.toString(),
      dateKey: doc.dateKey,
      elapsedMinutes: doc.elapsedMinutes,
      reason: doc.reason,
    };
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      const recovered = await FocusInterruptionModel.findOne({
        userId,
        clientRoundId: input.clientRoundId,
      });
      if (recovered) {
        return {
          id: recovered._id.toString(),
          dateKey: recovered.dateKey,
          elapsedMinutes: recovered.elapsedMinutes,
          reason: recovered.reason,
        };
      }
    }
    throw error;
  }
}

export async function getSessionAnalytics(
  userId: string,
  timezone: string,
  days = 7,
): Promise<SessionAnalyticsDto> {
  const now = new Date();
  const todayKey = getDateKeyInTimezone(now, timezone);
  const startKey = shiftDateKey(todayKey, -(days - 1));
  const thirtyDaysStartKey = shiftDateKey(todayKey, -29);
  const fetchStartKey = startKey < thirtyDaysStartKey ? startKey : thirtyDaysStartKey;
  const last7StartKey = shiftDateKey(todayKey, -6);
  const userObjectId = new mongoose.Types.ObjectId(userId);

  const [user, subjects, windowSessions, recentDates, recentInterruptions] = await Promise.all([
    UserModel.findById(userId).select('dailyStudyTargetHours').lean(),
    SubjectModel.find({ userId }).sort({ name: 1 }).lean(),
    StudySessionModel.find({
      userId: userObjectId,
      dateKey: { $gte: fetchStartKey, $lte: todayKey },
    })
      .select('subjectId durationMinutes dateKey startedAt source')
      .lean(),
    StudySessionModel.distinct('dateKey', {
      userId: userObjectId,
      dateKey: { $gte: shiftDateKey(todayKey, -365), $lte: todayKey },
    }),
    FocusInterruptionModel.find({
      userId: userObjectId,
      dateKey: { $gte: last7StartKey, $lte: todayKey },
    })
      .select('dateKey')
      .lean(),
  ]);

  return buildSessionAnalytics({
    sessions: windowSessions.map((s) => ({
      subjectId: s.subjectId ? s.subjectId.toString() : undefined,
      durationMinutes: s.durationMinutes,
      dateKey: s.dateKey,
      startedAt: s.startedAt,
      source: s.source,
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
    interruptions: recentInterruptions.map((item) => ({ dateKey: item.dateKey })),
  });
}
