import type {
  AssignmentPriority,
  DashboardUrgentAlertDto,
  NextMoveItemDto,
  SubjectAttendanceSummary,
} from '@shared/types/domain';
import { diffCalendarDaysInTimezone } from '../utils/timezone';
import {
  rankStudyTasks,
  type RankedStudyTask,
  type ScoringAssignmentInput,
  type ScoringExamInput,
  type ScoringSubjectInput,
} from './plannerScoring.service';

export interface NextMoveSubjectInput extends ScoringSubjectInput {
  color: string;
}

export interface BuildNextMoveInput {
  now: Date;
  timeZone: string;
  subjects: NextMoveSubjectInput[];
  attendanceSummaries: SubjectAttendanceSummary[];
  assignments: ScoringAssignmentInput[];
  exams: ScoringExamInput[];
  limit?: number;
}

function mapScoreToPriority(
  score: number,
  assignmentPriority?: AssignmentPriority,
): AssignmentPriority {
  if (score >= 60 || (assignmentPriority === 'high' && score >= 50)) {
    return 'high';
  }
  if (score >= 35) {
    return 'medium';
  }
  return 'low';
}

function formatDueWhy(daysUntil: number, isPastTimestamp: boolean): string {
  if (daysUntil < 0 || isPastTimestamp) return 'Overdue';
  if (daysUntil === 0) return 'Due today';
  if (daysUntil === 1) return 'Due tomorrow';
  return `Due in ${daysUntil} days`;
}

function formatExamWhy(daysUntil: number): string {
  if (daysUntil <= 0) return 'Exam today';
  if (daysUntil === 1) return 'Exam tomorrow';
  return `Exam in ${daysUntil} days`;
}

function buildWhyLabel(params: {
  task: RankedStudyTask;
  now: Date;
  timeZone: string;
  assignment?: ScoringAssignmentInput;
  exam?: ScoringExamInput;
  attendance?: SubjectAttendanceSummary;
}): string {
  const { task, now, timeZone, assignment, exam, attendance } = params;
  const parts: string[] = [];

  if (task.kind === 'assignment' && assignment) {
    const daysUntil = diffCalendarDaysInTimezone(now, assignment.dueDate, timeZone);
    parts.push(formatDueWhy(daysUntil, assignment.dueDate.getTime() < now.getTime()));
    if (attendance?.isBelowTarget) {
      parts.push('Attendance below target');
    } else if (task.scoreBreakdown.examProximityWeight >= 10) {
      parts.push('Upcoming exam');
    }
    return parts.join(' · ');
  }

  if (task.kind === 'exam' && exam) {
    const daysUntil = diffCalendarDaysInTimezone(now, exam.date, timeZone);
    parts.push(formatExamWhy(daysUntil));
    if (exam.weightage !== undefined) {
      parts.push(`${exam.weightage}% weightage`);
    } else if (attendance?.isBelowTarget) {
      parts.push('Attendance below target');
    }
    return parts.join(' · ');
  }

  if (attendance?.isBelowTarget) {
    return `Attendance below target (${Math.round(attendance.percentage)}% vs ${attendance.targetPercentage}%)`;
  }

  return 'Weekly study target catch-up';
}

/**
 * Computes the top N "Your Next Move" items using Plan My Day's deterministic
 * scoring engine, deduplicated across chunked tasks.
 */
export function buildNextMoveItems({
  now,
  timeZone,
  subjects,
  attendanceSummaries,
  assignments,
  exams,
  limit = 3,
}: BuildNextMoveInput): NextMoveItemDto[] {
  const ranked = rankStudyTasks({
    now,
    timeZone,
    subjects,
    attendanceSummaries,
    assignments,
    exams,
  });

  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const assignmentMap = new Map(assignments.map((a) => [a.id, a]));
  const examMap = new Map(exams.map((e) => [e.id, e]));
  const attendanceMap = new Map(attendanceSummaries.map((a) => [a.subjectId, a]));

  const seenKeys = new Set<string>();
  const items: NextMoveItemDto[] = [];

  for (const task of ranked) {
    const dedupeKey =
      task.kind === 'assignment' && task.assignmentId
        ? `asg:${task.assignmentId}`
        : task.kind === 'exam' && task.examId
          ? `exam:${task.examId}`
          : `catchup:${task.subjectId}`;

    if (seenKeys.has(dedupeKey)) {
      continue;
    }
    seenKeys.add(dedupeKey);

    const subject = subjectMap.get(task.subjectId);
    if (!subject) continue;

    const assignment = task.assignmentId ? assignmentMap.get(task.assignmentId) : undefined;
    const exam = task.examId ? examMap.get(task.examId) : undefined;
    const attendance = attendanceMap.get(task.subjectId);

    const title =
      task.kind === 'assignment' && assignment
        ? assignment.title
        : task.kind === 'exam' && exam
          ? `Revise: ${exam.title}`
          : `${subject.name} catch-up`;

    const why = buildWhyLabel({
      task,
      now,
      timeZone,
      assignment,
      exam,
      attendance,
    });

    items.push({
      id: dedupeKey,
      kind: task.kind,
      priority: mapScoreToPriority(task.score, assignment?.priority),
      title,
      subjectId: subject.id,
      subjectCode: subject.code,
      subjectName: subject.name,
      subjectColor: subject.color,
      why,
      score: task.score,
      actionType: task.kind === 'assignment' ? 'open_assignment' : 'start_plan',
      ...(task.assignmentId ? { assignmentId: task.assignmentId } : {}),
      ...(task.examId ? { examId: task.examId } : {}),
    });

    if (items.length >= limit) {
      break;
    }
  }

  return items;
}

/**
 * Surfaces urgent alerts only when there is an overdue assignment, an exam
 * within 3 days, or attendance below / within 3% of its target.
 */
export function buildUrgentAlerts({
  now,
  timeZone,
  subjects,
  attendanceSummaries,
  assignments,
  exams,
}: Omit<BuildNextMoveInput, 'limit'>): DashboardUrgentAlertDto[] {
  const alerts: DashboardUrgentAlertDto[] = [];
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));

  // 1. Overdue assignments
  const overdueAssignments = assignments.filter((a) => {
    const days = diffCalendarDaysInTimezone(now, a.dueDate, timeZone);
    return days < 0 || a.dueDate.getTime() < now.getTime();
  });

  if (overdueAssignments.length > 0) {
    const first = overdueAssignments[0]!;
    const subj = subjectMap.get(first.subjectId);
    alerts.push({
      id: 'urgent-overdue-assignments',
      kind: 'overdue_assignment',
      title:
        overdueAssignments.length === 1
          ? '1 overdue assignment'
          : `${overdueAssignments.length} overdue assignments`,
      detail: subj ? `${subj.code}: ${first.title}` : first.title,
      linkTo: '/assignments',
    });
  }

  // 2. Exams within 3 days
  const imminentExams = exams
    .map((exam) => ({
      exam,
      daysUntil: diffCalendarDaysInTimezone(now, exam.date, timeZone),
    }))
    .filter(({ daysUntil }) => daysUntil >= 0 && daysUntil <= 3)
    .sort((a, b) => a.daysUntil - b.daysUntil);

  for (const { exam, daysUntil } of imminentExams.slice(0, 2)) {
    const subj = subjectMap.get(exam.subjectId);
    const when = daysUntil === 0 ? 'today' : daysUntil === 1 ? 'tomorrow' : `in ${daysUntil} days`;
    alerts.push({
      id: `urgent-exam-${exam.id}`,
      kind: 'imminent_exam',
      title: `${subj ? `${subj.code} ` : ''}${exam.title} ${when}`,
      detail: exam.weightage !== undefined ? `${exam.weightage}% weightage` : 'Exam within 3 days',
      linkTo: '/timetable',
    });
  }

  // 3. Attendance below target or within 3% above target
  const riskSubjects = attendanceSummaries
    .filter((att) => att.totalHeld > 0 && (att.isBelowTarget || att.percentage <= att.targetPercentage + 3))
    .sort((a, b) => (a.percentage - a.targetPercentage) - (b.percentage - b.targetPercentage));

  for (const att of riskSubjects.slice(0, 2)) {
    const roundedPct = Math.round(att.percentage);
    alerts.push({
      id: `urgent-attendance-${att.subjectId}`,
      kind: 'attendance_risk',
      title: att.isBelowTarget
        ? `${att.subjectCode} attendance at ${roundedPct}%`
        : `${att.subjectCode} near ${att.targetPercentage}% limit (${roundedPct}%)`,
      detail: att.isBelowTarget
        ? att.classesMustAttend === -1
          ? `Below ${att.targetPercentage}% target`
          : `Attend next ${att.classesMustAttend} class${att.classesMustAttend === 1 ? '' : 'es'} to recover ${att.targetPercentage}%`
        : `Within 3% of ${att.targetPercentage}% target`,
      linkTo: '/attendance',
    });
  }

  return alerts;
}
