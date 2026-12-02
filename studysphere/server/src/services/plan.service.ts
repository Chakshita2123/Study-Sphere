import mongoose from 'mongoose';
import type { PaginationMeta } from '@shared/types/api';
import type { StudyPlanDto } from '@shared/types/domain';
import { AssignmentModel } from '../models/Assignment';
import { ExamModel } from '../models/Exam';
import { StudyPlanModel, type StudyBlockSubdoc, toStudyPlanDto } from '../models/StudyPlan';
import { StudySessionModel } from '../models/StudySession';
import { SubjectModel } from '../models/Subject';
import { ApiError } from '../utils/ApiError';
import { buildPaginationMeta } from '../utils/apiResponse';
import {
  getDateKeyInTimezone,
  getMinutesSinceMidnightInTimezone,
} from '../utils/timezone';
import type {
  GeneratePlanInput,
  ListPlansQuery,
  ReplanInput,
  UpdateBlockStatusInput,
} from '../validators/plan.validator';
import { getAttendanceSummary } from './attendance.service';
import { refineStudyPlanWithGemini } from './gemini.service';
import {
  packTasksIntoBlocks,
  parseHHmmToMinutes,
  roundUpTo15Minutes,
  type PackedStudyBlock,
} from './plannerSchedule.service';
import { rankStudyTasks } from './plannerScoring.service';

function toSubdocBlocks(blocks: PackedStudyBlock[]): StudyBlockSubdoc[] {
  return blocks.map((b) => ({
    blockId: b.blockId,
    type: b.type,
    title: b.title,
    ...(b.subjectId ? { subjectId: new mongoose.Types.ObjectId(b.subjectId) } : {}),
    ...(b.assignmentId ? { assignmentId: new mongoose.Types.ObjectId(b.assignmentId) } : {}),
    ...(b.examId ? { examId: new mongoose.Types.ObjectId(b.examId) } : {}),
    startTime: b.startTime,
    endTime: b.endTime,
    durationMinutes: b.durationMinutes,
    score: b.score,
    reason: b.reason,
    status: b.status,
  }));
}

async function loadPlannerInputs(userId: string) {
  const [subjects, attendanceSummary, assignments, exams] = await Promise.all([
    SubjectModel.find({ userId }).lean(),
    getAttendanceSummary(userId),
    AssignmentModel.find({ userId, status: { $ne: 'completed' } }).lean(),
    ExamModel.find({ userId, date: { $gte: new Date(Date.now() - 86_400_000) } }).lean(),
  ]);

  return {
    subjects: subjects.map((s) => ({
      id: s._id.toString(),
      name: s.name,
      code: s.code,
      difficulty: s.difficulty,
      weeklyStudyTargetHours: s.weeklyStudyTargetHours,
    })),
    attendanceSummaries: attendanceSummary.subjects,
    assignments: assignments.map((a) => ({
      id: a._id.toString(),
      subjectId: a.subjectId.toString(),
      title: a.title,
      dueDate: a.dueDate,
      priority: a.priority,
      estimatedHours: a.estimatedHours,
    })),
    exams: exams.map((e) => ({
      id: e._id.toString(),
      subjectId: e.subjectId.toString(),
      title: e.title,
      date: e.date,
      type: e.type,
      weightage: e.weightage,
    })),
  };
}

export async function getTodayPlan(
  userId: string,
  timezone: string,
): Promise<StudyPlanDto | null> {
  const dateKey = getDateKeyInTimezone(new Date(), timezone);
  const plan = await StudyPlanModel.findOne({ userId, dateKey });
  return plan ? toStudyPlanDto(plan) : null;
}

export async function listPlans(
  userId: string,
  query: ListPlansQuery,
): Promise<{ plans: StudyPlanDto[]; meta: PaginationMeta }> {
  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    StudyPlanModel.find({ userId })
      .sort({ dateKey: -1 })
      .skip(skip)
      .limit(query.limit),
    StudyPlanModel.countDocuments({ userId }),
  ]);

  return {
    plans: docs.map(toStudyPlanDto),
    meta: buildPaginationMeta(query.page, query.limit, total),
  };
}

export async function generateTodayPlan(
  userId: string,
  timezone: string,
  input: GeneratePlanInput,
): Promise<StudyPlanDto> {
  const now = new Date();
  const dateKey = getDateKeyInTimezone(now, timezone);
  const plannerData = await loadPlannerInputs(userId);

  const rankedTasks = rankStudyTasks({
    now,
    timeZone: timezone,
    ...plannerData,
  });

  const startMinutes = input.startTime
    ? parseHHmmToMinutes(input.startTime)
    : Math.max(9 * 60, roundUpTo15Minutes(getMinutesSinceMidnightInTimezone(now, timezone)));

  const packed = packTasksIntoBlocks({
    rankedTasks,
    availableHours: input.availableHours,
    startMinutes,
  });

  const refined = await refineStudyPlanWithGemini({
    blocks: packed,
    availableHours: input.availableHours,
    userNote: input.userNote,
  });

  const plan = await StudyPlanModel.findOneAndUpdate(
    { userId, dateKey },
    {
      $set: {
        availableHours: input.availableHours,
        userNote: input.userNote || undefined,
        summary: refined.summary,
        usedFallback: refined.usedFallback,
        blocks: toSubdocBlocks(refined.blocks),
      },
    },
    { upsert: true, new: true, runValidators: true },
  );

  return toStudyPlanDto(plan);
}

export async function replanRestOfDay(
  userId: string,
  timezone: string,
  planId: string,
  input: ReplanInput,
): Promise<StudyPlanDto> {
  const plan = await StudyPlanModel.findOne({ _id: planId, userId });
  if (!plan) {
    throw ApiError.notFound('Study plan not found', 'PLAN_NOT_FOUND');
  }

  const now = new Date();
  const preservedBlocks = plan.blocks.filter(
    (b) => b.status === 'done' || b.status === 'missed',
  );

  const excludedAssignmentIds = new Set<string>();
  const excludedExamIds = new Set<string>();
  for (const block of plan.blocks) {
    if (block.status === 'done') {
      if (block.assignmentId) excludedAssignmentIds.add(block.assignmentId.toString());
      if (block.examId) excludedExamIds.add(block.examId.toString());
    }
  }

  const uncompletedMinutes = plan.blocks
    .filter((b) => b.status !== 'done')
    .reduce((sum, b) => sum + b.durationMinutes, 0);

  const remainingHours =
    input.availableHours ??
    Math.min(16, Math.max(0.5, Math.round((uncompletedMinutes / 60) * 2) / 2));

  const plannerData = await loadPlannerInputs(userId);
  const rankedTasks = rankStudyTasks({
    now,
    timeZone: timezone,
    ...plannerData,
    excludeAssignmentIds: excludedAssignmentIds,
    excludeExamIds: excludedExamIds,
  });

  const startMinutes = roundUpTo15Minutes(getMinutesSinceMidnightInTimezone(now, timezone));
  const packed = packTasksIntoBlocks({
    rankedTasks,
    availableHours: remainingHours,
    startMinutes,
    blockIdPrefix: `rp_${Date.now().toString(36)}`,
  });

  const effectiveNote = input.userNote ?? plan.userNote;
  const refined = await refineStudyPlanWithGemini({
    blocks: packed,
    availableHours: remainingHours,
    userNote: effectiveNote,
  });

  plan.userNote = effectiveNote || undefined;
  plan.summary = `Re-planned remaining day: ${refined.summary}`;
  plan.usedFallback = refined.usedFallback;
  plan.blocks = [...preservedBlocks, ...toSubdocBlocks(refined.blocks)];
  await plan.save();

  return toStudyPlanDto(plan);
}

export async function updatePlanBlockStatus(
  userId: string,
  planId: string,
  blockId: string,
  input: UpdateBlockStatusInput,
): Promise<StudyPlanDto> {
  const plan = await StudyPlanModel.findOne({ _id: planId, userId });
  if (!plan) {
    throw ApiError.notFound('Study plan not found', 'PLAN_NOT_FOUND');
  }

  const block = plan.blocks.find((b) => b.blockId === blockId);
  if (!block) {
    throw ApiError.notFound('Study block not found', 'BLOCK_NOT_FOUND');
  }

  if (block.type === 'study' && block.subjectId) {
    if (input.status === 'done' && !block.sessionId) {
      const session = await StudySessionModel.create({
        userId,
        subjectId: block.subjectId,
        durationMinutes: block.durationMinutes,
        dateKey: plan.dateKey,
        source: 'plan',
        note: block.title,
      });
      block.sessionId = session._id;
    } else if (input.status !== 'done' && block.sessionId) {
      await StudySessionModel.findOneAndDelete({ _id: block.sessionId, userId });
      block.sessionId = undefined;
    }
  }

  block.status = input.status;
  await plan.save();

  return toStudyPlanDto(plan);
}
