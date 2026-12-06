import mongoose from 'mongoose';
import type { DashboardDto, WeeklyStudyDayPoint } from '@shared/types/domain';
import { AssignmentModel, toAssignmentDto } from '../models/Assignment';
import { ExamModel, toExamDto } from '../models/Exam';
import { StudyPlanModel, toStudyPlanDto } from '../models/StudyPlan';
import { StudySessionModel } from '../models/StudySession';
import { SubjectModel, toSubjectDto } from '../models/Subject';
import { TimetableModel, toTimetableDto } from '../models/Timetable';
import {
  getDateKeyInTimezone,
  getDayOfWeekInTimezone,
  shiftDateKey,
} from '../utils/timezone';
import { getAttendanceSummary } from './attendance.service';
import { buildNextMoveItems, buildUrgentAlerts } from './nextMove.service';
import { getSampleDataStatus } from './sampleData.service';

function formatShortDayLabel(dateKey: string): string {
  const [y = 1970, m = 1, d = 1] = dateKey.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
  }).format(utc);
}

export async function getDashboardOverview(
  userId: string,
  timezone: string,
): Promise<DashboardDto> {
  const now = new Date();
  const todayDateKey = getDateKeyInTimezone(now, timezone);
  const todayDow = getDayOfWeekInTimezone(now, timezone);
  const weekStartKey = shiftDateKey(todayDateKey, -6);
  const userObjectId = new mongoose.Types.ObjectId(userId);

  const [
    subjects,
    attendance,
    assignments,
    exams,
    todaySlots,
    todayPlanDoc,
    weeklyAgg,
    sampleStatus,
  ] = await Promise.all([
    SubjectModel.find({ userId }).sort({ name: 1 }),
    getAttendanceSummary(userId),
    AssignmentModel.find({ userId, status: { $ne: 'completed' } }).sort({ dueDate: 1 }),
    ExamModel.find({ userId, date: { $gte: new Date(now.getTime() - 12 * 3600 * 1000) } }).sort({
      date: 1,
    }),
    TimetableModel.find({ userId, dayOfWeek: todayDow }).sort({ startTime: 1 }),
    StudyPlanModel.findOne({ userId, dateKey: todayDateKey }),
    StudySessionModel.aggregate<{ _id: string; totalMinutes: number }>([
      {
        $match: {
          userId: userObjectId,
          dateKey: { $gte: weekStartKey, $lte: todayDateKey },
        },
      },
      {
        $group: {
          _id: '$dateKey',
          totalMinutes: { $sum: '$durationMinutes' },
        },
      },
    ]),
    getSampleDataStatus(userId),
  ]);

  const minutesByDate = new Map(weeklyAgg.map((row) => [row._id, row.totalMinutes]));
  const weeklyStudyHours: WeeklyStudyDayPoint[] = [];
  let totalMinutes = 0;

  for (let offset = -6; offset <= 0; offset += 1) {
    const key = shiftDateKey(todayDateKey, offset);
    const mins = minutesByDate.get(key) ?? 0;
    totalMinutes += mins;
    weeklyStudyHours.push({
      dateKey: key,
      label: formatShortDayLabel(key),
      minutes: mins,
      hours: Math.round((mins / 60) * 100) / 100,
    });
  }

  const todayEntry = weeklyStudyHours[weeklyStudyHours.length - 1];
  const subjectDtos = subjects.map(toSubjectDto);
  const scoringSubjects = subjectDtos.map((s) => ({
    id: s.id,
    name: s.name,
    code: s.code,
    color: s.color,
    difficulty: s.difficulty,
    weeklyStudyTargetHours: s.weeklyStudyTargetHours,
  }));
  const scoringAssignments = assignments.map((a) => ({
    id: a._id.toString(),
    subjectId: a.subjectId.toString(),
    title: a.title,
    dueDate: a.dueDate,
    priority: a.priority,
    estimatedHours: a.estimatedHours,
  }));
  const scoringExams = exams.map((e) => ({
    id: e._id.toString(),
    subjectId: e.subjectId.toString(),
    title: e.title,
    date: e.date,
    type: e.type,
    weightage: e.weightage,
  }));

  const nextMoves = buildNextMoveItems({
    now,
    timeZone: timezone,
    subjects: scoringSubjects,
    attendanceSummaries: attendance.subjects,
    assignments: scoringAssignments,
    exams: scoringExams,
    limit: 3,
  });

  const urgentAlerts = buildUrgentAlerts({
    now,
    timeZone: timezone,
    subjects: scoringSubjects,
    attendanceSummaries: attendance.subjects,
    assignments: scoringAssignments,
    exams: scoringExams,
  });

  return {
    todayDateKey,
    subjects: subjectDtos,
    attendance,
    upcomingDeadlines: assignments.slice(0, 6).map((doc) => toAssignmentDto(doc, now, timezone)),
    upcomingExams: exams.slice(0, 4).map(toExamDto),
    todayTimetable: todaySlots.map(toTimetableDto),
    todayPlan: todayPlanDoc ? toStudyPlanDto(todayPlanDoc) : null,
    weeklyStudyHours,
    weeklyTotalHours: Math.round((totalMinutes / 60) * 100) / 100,
    todayLoggedHours: todayEntry?.hours ?? 0,
    nextMoves,
    urgentAlerts,
    hasSampleData: sampleStatus.hasSampleData,
  };
}
