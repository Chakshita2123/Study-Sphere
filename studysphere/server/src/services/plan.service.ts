import mongoose from 'mongoose';
import type { PaginationMeta } from '@shared/types/api';
import type { StudyPlanDto } from '@shared/types/domain';
import { env } from '../config/env';
import { AssignmentModel } from '../models/Assignment';
import { ExamModel } from '../models/Exam';
import {
  StudyPlanModel,
  type StudyBlockSubdoc,
  type UnscheduledTaskSubdoc,
  toStudyPlanDto,
} from '../models/StudyPlan';
import { StudySessionModel } from '../models/StudySession';
import { SubjectModel } from '../models/Subject';
import { TimetableModel } from '../models/Timetable';
import { ApiError } from '../utils/ApiError';
import { buildPaginationMeta } from '../utils/apiResponse';
import {
  getDateKeyInTimezone,
  getDayOfWeekInTimezone,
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
  type UnscheduledStudyTask,
} from './plannerSchedule.service';
import { rankStudyTasks } from './plannerScoring.service';

function toSubdocBlocks(blocks: PackedStudyBlock[]): StudyBlockSubdoc[] {
  return blocks.map((b) => ({
    blockId: b.blockId,
    type: b.type,
    ...(b.taskRef ? { taskRef: b.taskRef } : {}),
    title: b.title,
    ...(b.subjectId ? { subjectId: new mongoose.Types.ObjectId(b.subjectId) } : {}),
    ...(b.assignmentId ? { assignmentId: new mongoose.Types.ObjectId(b.assignmentId) } : {}),
    ...(b.examId ? { examId: new mongoose.Types.ObjectId(b.examId) } : {}),
    startTime: b.startTime,
    endTime: b.endTime,
    durationMinutes: b.durationMinutes,
    score: b.score,
    ...(b.scoreBreakdown ? { scoreBreakdown: b.scoreBreakdown } : {}),
    reason: b.reason,
    status: b.status,
  }));
}

function toUnscheduledSubdocs(tasks: UnscheduledStudyTask[]): UnscheduledTaskSubdoc[] {
  return tasks.map((t) => ({
    title: t.title,
    ...(t.subjectId ? { subjectId: new mongoose.Types.ObjectId(t.subjectId) } : {}),
    ...(t.taskRef ? { taskRef: t.taskRef } : {}),
    ...(t.assignmentId ? { assignmentId: new mongoose.Types.ObjectId(t.assignmentId) } : {}),
    ...(t.examId ? { examId: new mongoose.Types.ObjectId(t.examId) } : {}),
    remainingMinutes: t.remainingMinutes,
    score: t.score,
    reason: t.reason,
  }));
}

async function loadPlannerInputs(userId: string, now: Date, timeZone: string) {
  const todayDow = getDayOfWeekInTimezone(now, timeZone);
  const [subjects, attendanceSummary, assignments, exams, todayTimetable] = await Promise.all([
    SubjectModel.find({ userId }).lean(),
    getAttendanceSummary(userId),
    AssignmentModel.find({ userId, status: { $ne: 'completed' } }).lean(),
    ExamModel.find({ userId, date: { $gte: new Date(now.getTime() - 12 * 3600 * 1000) } }).lean(),
    TimetableModel.find({ userId, dayOfWeek: todayDow }).sort({ startTime: 1 }).lean(),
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
    classSlots: todayTimetable.map((slot) => ({
      startTime: slot.startTime,
      endTime: slot.endTime,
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
  const plannerData = await loadPlannerInputs(userId, now, timezone);

  const rankedTasks = rankStudyTasks({
    now,
    timeZone: timezone,
    subjects: plannerData.subjects,
    attendanceSummaries: plannerData.attendanceSummaries,
    assignments: plannerData.assignments,
    exams: plannerData.exams,
  });

  const mood = input.mood ?? 'normal';
  const note = input.note ?? input.userNote;
  const nowRounded = roundUpTo15Minutes(getMinutesSinceMidnightInTimezone(now, timezone));
  const startMinutes = input.startTime
    ? Math.max(nowRounded, parseHHmmToMinutes(input.startTime))
    : Math.max(9 * 60, nowRounded);
  const endOfDayMinutes = parseHHmmToMinutes(env.PLANNER_END_OF_DAY);

  const schedule = packTasksIntoBlocks({
    rankedTasks,
    availableHours: input.availableHours,
    startMinutes,
    endOfDayMinutes,
    classSlots: plannerData.classSlots,
    mood,
  });

  const refined = await refineStudyPlanWithGemini({
    blocks: schedule.blocks,
    freeWindows: schedule.freeWindows,
    availableHours: input.availableHours,
    mood,
    userNote: note,
  });

  const plan = await StudyPlanModel.findOneAndUpdate(
    { userId, dateKey },
    {
      $set: {
        availableHours: input.availableHours,
        mood,
        userNote: note || undefined,
        summary: refined.summary,
        aiStatus: refined.aiStatus,
        usedFallback: refined.usedFallback,
        blocks: toSubdocBlocks(refined.blocks),
        unscheduled: toUnscheduledSubdocs(schedule.unscheduled),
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
  const todayKey = getDateKeyInTimezone(now, timezone);
  if (plan.dateKey !== todayKey) {
    throw ApiError.badRequest("Only today's plan can be re-planned", undefined, 'PLAN_NOT_TODAY');
  }

  // Keep only completed ("done") blocks; missed & pending blocks are re-scored and re-packed
  const preservedBlocks = plan.blocks.filter((b) => b.status === 'done');

  const doneMinutesByAssignment = new Map<string, number>();
  const doneMinutesByExam = new Map<string, number>();
  let doneStudyMinutes = 0;

  for (const block of preservedBlocks) {
    if (block.type !== 'study') continue;
    doneStudyMinutes += block.durationMinutes;
    if (block.assignmentId) {
      const aid = block.assignmentId.toString();
      doneMinutesByAssignment.set(aid, (doneMinutesByAssignment.get(aid) ?? 0) + block.durationMinutes);
    }
    if (block.examId) {
      const eid = block.examId.toString();
      doneMinutesByExam.set(eid, (doneMinutesByExam.get(eid) ?? 0) + block.durationMinutes);
    }
  }

  const uncompletedStudyMinutes = plan.blocks
    .filter((b) => b.type === 'study' && b.status !== 'done')
    .reduce((sum, b) => sum + b.durationMinutes, 0);

  const remainingBudgetMinutes = Math.max(
    uncompletedStudyMinutes,
    Math.max(0, Math.round(plan.availableHours * 60) - doneStudyMinutes),
  );
  const remainingHours =
    input.availableHours ??
    Math.min(16, Math.max(0.5, Math.round((remainingBudgetMinutes / 60) * 2) / 2));

  const plannerData = await loadPlannerInputs(userId, now, timezone);
  const adjustedAssignments = plannerData.assignments.flatMap((assignment) => {
    const doneMins = doneMinutesByAssignment.get(assignment.id) ?? 0;
    const remainingMins = Math.round(assignment.estimatedHours * 60) - doneMins;
    if (remainingMins < 25) {
      return [];
    }
    return [
      {
        ...assignment,
        estimatedHours: Math.max(0.5, Math.round((remainingMins / 60) * 100) / 100),
      },
    ];
  });

  const rankedTasks = rankStudyTasks({
    now,
    timeZone: timezone,
    subjects: plannerData.subjects,
    attendanceSummaries: plannerData.attendanceSummaries,
    assignments: adjustedAssignments,
    exams: plannerData.exams,
    doneMinutesByExamId: doneMinutesByExam,
  });

  const mood = input.mood ?? plan.mood ?? 'normal';
  const effectiveNote = input.note ?? input.userNote ?? plan.userNote;
  const startMinutes = roundUpTo15Minutes(getMinutesSinceMidnightInTimezone(now, timezone));
  const endOfDayMinutes = parseHHmmToMinutes(env.PLANNER_END_OF_DAY);
  const busySlots = [
    ...plannerData.classSlots,
    ...preservedBlocks.map((b) => ({ startTime: b.startTime, endTime: b.endTime })),
  ];

  const schedule = packTasksIntoBlocks({
    rankedTasks,
    availableHours: remainingHours,
    startMinutes,
    endOfDayMinutes,
    classSlots: busySlots,
    mood,
    blockIdPrefix: `rp_${Date.now().toString(36)}`,
  });

  const refined = await refineStudyPlanWithGemini({
    blocks: schedule.blocks,
    freeWindows: schedule.freeWindows,
    availableHours: remainingHours,
    mood,
    userNote: effectiveNote,
  });

  plan.mood = mood;
  plan.userNote = effectiveNote || undefined;
  plan.summary = `Re-planned remaining day: ${refined.summary}`;
  plan.aiStatus = refined.aiStatus;
  plan.usedFallback = refined.usedFallback;
  plan.blocks = [...preservedBlocks, ...toSubdocBlocks(refined.blocks)];
  plan.unscheduled = toUnscheduledSubdocs(schedule.unscheduled);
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
        startedAt: new Date(),
        durationMinutes: block.durationMinutes,
        dateKey: plan.dateKey,
        source: 'plan',
        planBlockId: block.blockId,
        note: block.title,
      });
      block.sessionId = session._id;
    } else if (input.status !== 'done' && block.sessionId) {
      const linkedSession = await StudySessionModel.findOne({ _id: block.sessionId, userId });
      if (linkedSession && linkedSession.source === 'plan') {
        await StudySessionModel.deleteOne({ _id: linkedSession._id, userId });
        block.sessionId = undefined;
      }
    }
  }

  block.status = input.status;
  await plan.save();

  return toStudyPlanDto(plan);
}
