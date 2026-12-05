import type {
  AssignmentPriority,
  ExamType,
  ScoreBreakdownDto,
  SubjectAttendanceSummary,
  TaskRefType,
} from '@shared/types/domain';
import { diffCalendarDaysInTimezone } from '../utils/timezone';

export const SCORING_WEIGHTS = {
  deadlineUrgency: 35,
  examProximityWeight: 25,
  priority: 15,
  subjectDifficulty: 10,
  attendanceRisk: 10,
  remainingEffort: 5,
} as const;

export interface ScoringSubjectInput {
  id: string;
  name: string;
  code: string;
  difficulty: 1 | 2 | 3 | 4 | 5;
  weeklyStudyTargetHours?: number;
}

export interface ScoringAssignmentInput {
  id: string;
  subjectId: string;
  title: string;
  dueDate: Date;
  priority: AssignmentPriority;
  estimatedHours: number;
}

export interface ScoringExamInput {
  id: string;
  subjectId: string;
  title: string;
  date: Date;
  type: ExamType;
  weightage?: number;
}

export interface RankedStudyTask {
  taskKey: string;
  kind: 'assignment' | 'exam' | 'catchup';
  taskRef: TaskRefType;
  title: string;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  difficulty: 1 | 2 | 3 | 4 | 5;
  assignmentId?: string;
  examId?: string;
  dueDateLabel?: string;
  estimatedMinutes: number;
  score: number;
  scoreBreakdown: ScoreBreakdownDto;
  reason: string;
}

export interface ScoreTasksInput {
  now: Date;
  timeZone: string;
  subjects: ScoringSubjectInput[];
  attendanceSummaries: SubjectAttendanceSummary[];
  assignments: ScoringAssignmentInput[];
  exams: ScoringExamInput[];
  excludeAssignmentIds?: Set<string>;
  excludeExamIds?: Set<string>;
  doneMinutesByExamId?: Map<string, number>;
}

const PRIORITY_NORM: Record<AssignmentPriority, number> = {
  high: 1,
  medium: 0.6,
  low: 0.2,
};

const EXAM_PRIORITY_NORM: Record<ExamType, number> = {
  endsem: 1,
  midsem: 0.75,
  quiz: 0.45,
};

function computeDeadlineUrgencyNorm(now: Date, dueDate: Date, timeZone: string): number {
  const daysUntil = diffCalendarDaysInTimezone(now, dueDate, timeZone);
  if (daysUntil < 0 || dueDate.getTime() < now.getTime()) return 1;
  if (daysUntil === 0) return 0.95;
  if (daysUntil === 1) return 0.85;
  if (daysUntil <= 14) {
    return Math.max(0.05, 0.85 - ((daysUntil - 1) / 13) * 0.8);
  }
  return 0.05;
}

function computeExamProximityWeightNorm(
  daysUntil: number,
  weightage?: number,
): number {
  if (daysUntil < 0) return 0;
  let proxNorm = 0.05;
  if (daysUntil <= 0) proxNorm = 1;
  else if (daysUntil === 1) proxNorm = 0.95;
  else if (daysUntil <= 14) proxNorm = Math.max(0.15, 1 - daysUntil / 15);
  else if (daysUntil <= 30) proxNorm = 0.1;

  const weightNorm = Math.min(1, Math.max(0.1, (weightage ?? 20) / 100));
  return Math.min(1, proxNorm * (0.45 + 0.55 * weightNorm));
}

function computeAttendanceRiskNorm(att?: SubjectAttendanceSummary): number {
  if (!att || !att.isBelowTarget) return 0;
  const deficit = Math.max(0, att.targetPercentage - att.percentage);
  return Math.min(1, 0.5 + deficit / 30);
}

function computeRemainingEffortNorm(estimatedMinutes: number): number {
  return Math.min(1, Math.max(0.1, estimatedMinutes / 180));
}

function splitDurationIntoChunks(totalMinutes: number, maxChunkMinutes = 90): number[] {
  const clampedTotal = Math.max(25, Math.round(totalMinutes));
  if (clampedTotal <= 120) {
    return [clampedTotal];
  }
  const chunkCount = Math.ceil(clampedTotal / maxChunkMinutes);
  const base = Math.floor(clampedTotal / chunkCount);
  const remainder = clampedTotal % chunkCount;
  return Array.from({ length: chunkCount }, (_, i) => base + (i < remainder ? 1 : 0));
}

function buildBreakdownAndTotal(norms: {
  deadlineUrgency: number;
  examProximityWeight: number;
  priority: number;
  subjectDifficulty: number;
  attendanceRisk: number;
  remainingEffort: number;
}): { score: number; scoreBreakdown: ScoreBreakdownDto } {
  const scoreBreakdown: ScoreBreakdownDto = {
    deadlineUrgency: Math.round(norms.deadlineUrgency * SCORING_WEIGHTS.deadlineUrgency * 10) / 10,
    examProximityWeight:
      Math.round(norms.examProximityWeight * SCORING_WEIGHTS.examProximityWeight * 10) / 10,
    priority: Math.round(norms.priority * SCORING_WEIGHTS.priority * 10) / 10,
    subjectDifficulty:
      Math.round(norms.subjectDifficulty * SCORING_WEIGHTS.subjectDifficulty * 10) / 10,
    attendanceRisk: Math.round(norms.attendanceRisk * SCORING_WEIGHTS.attendanceRisk * 10) / 10,
    remainingEffort:
      Math.round(norms.remainingEffort * SCORING_WEIGHTS.remainingEffort * 10) / 10,
  };

  const sum =
    scoreBreakdown.deadlineUrgency +
    scoreBreakdown.examProximityWeight +
    scoreBreakdown.priority +
    scoreBreakdown.subjectDifficulty +
    scoreBreakdown.attendanceRisk +
    scoreBreakdown.remainingEffort;

  return {
    score: Math.min(100, Math.max(0, Math.round(sum))),
    scoreBreakdown,
  };
}

export function buildTemplateReasonFromBreakdown(params: {
  taskRef: TaskRefType;
  scoreBreakdown: ScoreBreakdownDto;
  subjectCode: string;
  dueDateLabel?: string;
}): string {
  const { taskRef, scoreBreakdown, subjectCode, dueDateLabel } = params;
  const highlights: string[] = [];

  if (scoreBreakdown.deadlineUrgency >= 30) {
    highlights.push(dueDateLabel ? `${dueDateLabel} deadline urgency` : 'immediate deadline urgency');
  } else if (scoreBreakdown.deadlineUrgency >= 15) {
    highlights.push(dueDateLabel ? `due ${dueDateLabel}` : 'approaching deadline');
  }

  if (scoreBreakdown.examProximityWeight >= 10) {
    highlights.push(`upcoming weighted exam in ${subjectCode}`);
  }

  if (scoreBreakdown.attendanceRisk > 0) {
    highlights.push(`${subjectCode} attendance below target`);
  }

  if (scoreBreakdown.subjectDifficulty >= 8) {
    highlights.push('high subject difficulty');
  }

  if (highlights.length === 0) {
    return taskRef === 'revision'
      ? `Scheduled focused ${subjectCode} exam revision based on weekly study target.`
      : `Prioritized ${subjectCode} coursework based on priority and effort.`;
  }

  return `Prioritized for ${highlights.join(', ')}.`;
}

export function rankStudyTasks({
  now,
  timeZone,
  subjects,
  attendanceSummaries,
  assignments,
  exams,
  excludeAssignmentIds = new Set<string>(),
  excludeExamIds = new Set<string>(),
  doneMinutesByExamId = new Map<string, number>(),
}: ScoreTasksInput): RankedStudyTask[] {
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const attendanceMap = new Map(attendanceSummaries.map((a) => [a.subjectId, a]));

  // Best upcoming exam per subject (for assignment boost + subject revision candidate)
  const bestExamBySubject = new Map<
    string,
    { exam: ScoringExamInput; daysUntil: number; examNorm: number }
  >();

  for (const exam of exams) {
    const daysUntil = diffCalendarDaysInTimezone(now, exam.date, timeZone);
    if (daysUntil < 0) continue;
    const examNorm = computeExamProximityWeightNorm(daysUntil, exam.weightage);
    const current = bestExamBySubject.get(exam.subjectId);
    if (!current || examNorm > current.examNorm) {
      bestExamBySubject.set(exam.subjectId, { exam, daysUntil, examNorm });
    }
  }

  const tasks: RankedStudyTask[] = [];
  const coveredSubjects = new Set<string>();

  // 1. Assignment candidates (split >2h into chunks <= 90 min)
  for (const assignment of assignments) {
    if (excludeAssignmentIds.has(assignment.id)) continue;
    const subject = subjectMap.get(assignment.subjectId);
    if (!subject) continue;

    coveredSubjects.add(subject.id);
    const att = attendanceMap.get(subject.id);
    const linkedExam = bestExamBySubject.get(subject.id);
    const daysUntilDue = diffCalendarDaysInTimezone(now, assignment.dueDate, timeZone);
    const totalMinutes = Math.max(25, Math.round(assignment.estimatedHours * 60));

    const deadlineUrgencyNorm = computeDeadlineUrgencyNorm(now, assignment.dueDate, timeZone);
    const examNorm = linkedExam?.examNorm ?? 0;
    const priorityNorm = PRIORITY_NORM[assignment.priority];
    const difficultyNorm = subject.difficulty / 5;
    const attendanceNorm = computeAttendanceRiskNorm(att);
    const effortNorm = computeRemainingEffortNorm(totalMinutes);

    const { score, scoreBreakdown } = buildBreakdownAndTotal({
      deadlineUrgency: deadlineUrgencyNorm,
      examProximityWeight: examNorm,
      priority: priorityNorm,
      subjectDifficulty: difficultyNorm,
      attendanceRisk: attendanceNorm,
      remainingEffort: effortNorm,
    });

    const dueDateLabel =
      daysUntilDue < 0
        ? 'overdue'
        : daysUntilDue === 0
          ? 'today'
          : daysUntilDue === 1
            ? 'tomorrow'
            : `in ${daysUntilDue}d`;

    const reason = buildTemplateReasonFromBreakdown({
      taskRef: 'assignment',
      scoreBreakdown,
      subjectCode: subject.code,
      dueDateLabel,
    });

    const chunks = splitDurationIntoChunks(totalMinutes, 90);
    chunks.forEach((chunkMinutes, idx) => {
      const chunkTitle =
        chunks.length > 1
          ? `${subject.code}: ${assignment.title} (${idx + 1}/${chunks.length})`
          : `${subject.code}: ${assignment.title}`;

      tasks.push({
        taskKey: `asg_${assignment.id}_${idx + 1}`,
        kind: 'assignment',
        taskRef: 'assignment',
        title: chunkTitle,
        subjectId: subject.id,
        subjectCode: subject.code,
        subjectName: subject.name,
        difficulty: subject.difficulty,
        assignmentId: assignment.id,
        dueDateLabel,
        estimatedMinutes: chunkMinutes,
        score,
        scoreBreakdown,
        reason,
      });
    });
  }

  // 2. Revision candidates per subject with upcoming exams
  for (const [subjectId, info] of bestExamBySubject.entries()) {
    const { exam, daysUntil, examNorm } = info;
    if (excludeExamIds.has(exam.id)) continue;
    const subject = subjectMap.get(subjectId);
    if (!subject) continue;

    coveredSubjects.add(subject.id);
    const att = attendanceMap.get(subject.id);

    const baseRevisionMinutes = subject.weeklyStudyTargetHours
      ? Math.min(180, Math.max(45, Math.round(subject.weeklyStudyTargetHours * 15)))
      : 60;
    const completedRevisionMinutes = doneMinutesByExamId.get(exam.id) ?? 0;
    const defaultRevisionMinutes = baseRevisionMinutes - completedRevisionMinutes;
    if (defaultRevisionMinutes < 25) continue;

    // Near exams also get an urgency lift so imminent exams compete realistically
    const examDeadlineUrgencyNorm =
      daysUntil <= 1 ? 0.8 : daysUntil <= 3 ? 0.5 : daysUntil <= 7 ? 0.25 : 0;

    const { score, scoreBreakdown } = buildBreakdownAndTotal({
      deadlineUrgency: examDeadlineUrgencyNorm,
      examProximityWeight: examNorm,
      priority: EXAM_PRIORITY_NORM[exam.type],
      subjectDifficulty: subject.difficulty / 5,
      attendanceRisk: computeAttendanceRiskNorm(att),
      remainingEffort: computeRemainingEffortNorm(defaultRevisionMinutes),
    });

    const dueDateLabel =
      daysUntil === 0 ? 'exam today' : daysUntil === 1 ? 'exam tomorrow' : `exam in ${daysUntil}d`;
    const reason = buildTemplateReasonFromBreakdown({
      taskRef: 'revision',
      scoreBreakdown,
      subjectCode: subject.code,
      dueDateLabel,
    });

    const chunks = splitDurationIntoChunks(defaultRevisionMinutes, 90);
    chunks.forEach((chunkMinutes, idx) => {
      tasks.push({
        taskKey: `rev_${exam.id}_${idx + 1}`,
        kind: 'exam',
        taskRef: 'revision',
        title:
          chunks.length > 1
            ? `${subject.code} Revision: ${exam.title} (${idx + 1}/${chunks.length})`
            : `${subject.code} Revision: ${exam.title}`,
        subjectId: subject.id,
        subjectCode: subject.code,
        subjectName: subject.name,
        difficulty: subject.difficulty,
        examId: exam.id,
        dueDateLabel,
        estimatedMinutes: chunkMinutes,
        score,
        scoreBreakdown,
        reason,
      });
    });
  }

  // 3. Low-attendance recovery candidate for subjects without assignments/exams
  for (const subject of subjects) {
    const att = attendanceMap.get(subject.id);
    if (coveredSubjects.has(subject.id) || !att?.isBelowTarget) continue;

    const durationMinutes = subject.weeklyStudyTargetHours
      ? Math.min(90, Math.max(30, Math.round(subject.weeklyStudyTargetHours * 15)))
      : 60;

    const { score, scoreBreakdown } = buildBreakdownAndTotal({
      deadlineUrgency: 0,
      examProximityWeight: 0,
      priority: 0.4,
      subjectDifficulty: subject.difficulty / 5,
      attendanceRisk: computeAttendanceRiskNorm(att),
      remainingEffort: computeRemainingEffortNorm(durationMinutes),
    });

    const reason = buildTemplateReasonFromBreakdown({
      taskRef: 'catchup',
      scoreBreakdown,
      subjectCode: subject.code,
    });

    tasks.push({
      taskKey: `sub_${subject.id}`,
      kind: 'catchup',
      taskRef: 'catchup',
      title: `${subject.code}: Concept Review & Catch-up`,
      subjectId: subject.id,
      subjectCode: subject.code,
      subjectName: subject.name,
      difficulty: subject.difficulty,
      estimatedMinutes: durationMinutes,
      score,
      scoreBreakdown,
      reason,
    });
  }

  return tasks.sort((a, b) => b.score - a.score || a.estimatedMinutes - b.estimatedMinutes);
}
