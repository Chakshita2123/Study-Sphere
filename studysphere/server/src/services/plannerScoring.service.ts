import type {
  AssignmentPriority,
  ExamType,
  SubjectAttendanceSummary,
} from '@shared/types/domain';
import { diffCalendarDaysInTimezone } from '../utils/timezone';

export interface ScoringSubjectInput {
  id: string;
  name: string;
  code: string;
  difficulty: 1 | 2 | 3 | 4 | 5;
  weeklyStudyTargetHours: number;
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
  title: string;
  subjectId: string;
  subjectCode: string;
  assignmentId?: string;
  examId?: string;
  estimatedMinutes: number;
  score: number;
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
}

const PRIORITY_WEIGHT: Record<AssignmentPriority, number> = {
  high: 20,
  medium: 12,
  low: 5,
};

const EXAM_TYPE_WEIGHT: Record<ExamType, number> = {
  endsem: 18,
  midsem: 14,
  quiz: 8,
};

function deadlineProximityScore(daysUntil: number): number {
  if (daysUntil < 0) return 45;
  if (daysUntil === 0) return 40;
  if (daysUntil === 1) return 34;
  if (daysUntil <= 3) return 26;
  if (daysUntil <= 7) return 16;
  return 8;
}

function examProximityScore(daysUntil: number): number {
  if (daysUntil < 0) return 0;
  if (daysUntil <= 1) return 42;
  if (daysUntil <= 3) return 34;
  if (daysUntil <= 7) return 24;
  if (daysUntil <= 14) return 14;
  if (daysUntil <= 21) return 8;
  return 0;
}

function attendancePenaltyBoost(att?: SubjectAttendanceSummary): number {
  if (!att || !att.isBelowTarget) return 0;
  const deficit = Math.max(0, att.targetPercentage - att.percentage);
  return Math.min(20, Math.round(10 + deficit * 0.5));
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
}: ScoreTasksInput): RankedStudyTask[] {
  const subjectMap = new Map(subjects.map((s) => [s.id, s]));
  const attendanceMap = new Map(attendanceSummaries.map((a) => [a.subjectId, a]));

  // Nearest upcoming exam boost per subject
  const nearestExamScoreBySubject = new Map<string, { score: number; daysUntil: number; title: string }>();
  for (const exam of exams) {
    const daysUntil = diffCalendarDaysInTimezone(now, exam.date, timeZone);
    if (daysUntil < 0) continue;
    const base = examProximityScore(daysUntil);
    const current = nearestExamScoreBySubject.get(exam.subjectId);
    if (!current || base > current.score) {
      nearestExamScoreBySubject.set(exam.subjectId, {
        score: base,
        daysUntil,
        title: exam.title,
      });
    }
  }

  const tasks: RankedStudyTask[] = [];
  const coveredSubjects = new Set<string>();

  for (const assignment of assignments) {
    if (excludeAssignmentIds.has(assignment.id)) continue;
    const subject = subjectMap.get(assignment.subjectId);
    if (!subject) continue;

    coveredSubjects.add(subject.id);
    const att = attendanceMap.get(subject.id);
    const daysUntilDue = diffCalendarDaysInTimezone(now, assignment.dueDate, timeZone);

    const dueScore = deadlineProximityScore(daysUntilDue);
    const prioScore = PRIORITY_WEIGHT[assignment.priority];
    const diffScore = subject.difficulty * 2;
    const attScore = attendancePenaltyBoost(att);
    const linkedExam = nearestExamScoreBySubject.get(subject.id);
    const examBoost = linkedExam ? Math.round(linkedExam.score * 0.45) : 0;

    const totalScore = Math.min(
      100,
      Math.round(dueScore + prioScore + diffScore + attScore + examBoost),
    );

    const reasons: string[] = [];
    if (daysUntilDue < 0) reasons.push('Overdue assignment');
    else if (daysUntilDue === 0) reasons.push('Due today');
    else if (daysUntilDue <= 3) reasons.push(`Due in ${daysUntilDue}d`);
    if (assignment.priority === 'high') reasons.push('high priority');
    if (att?.isBelowTarget) {
      reasons.push(`${subject.code} attendance (${att.percentage}%) is below ${att.targetPercentage}%`);
    }
    if (linkedExam && linkedExam.daysUntil <= 7) {
      reasons.push(`${linkedExam.title} in ${linkedExam.daysUntil}d`);
    }
    if (subject.difficulty >= 4) reasons.push(`difficulty ${subject.difficulty}/5`);

    tasks.push({
      taskKey: `asg_${assignment.id}`,
      kind: 'assignment',
      title: `${subject.code}: ${assignment.title}`,
      subjectId: subject.id,
      subjectCode: subject.code,
      assignmentId: assignment.id,
      estimatedMinutes: Math.max(25, Math.round(assignment.estimatedHours * 60)),
      score: totalScore,
      reason:
        reasons.length > 0
          ? reasons.join('; ')
          : `Scheduled ${assignment.priority}-priority coursework for ${subject.name}.`,
    });
  }

  for (const exam of exams) {
    if (excludeExamIds.has(exam.id)) continue;
    const subject = subjectMap.get(exam.subjectId);
    if (!subject) continue;

    const daysUntil = diffCalendarDaysInTimezone(now, exam.date, timeZone);
    const proxScore = examProximityScore(daysUntil);
    if (proxScore === 0) continue;

    coveredSubjects.add(subject.id);
    const att = attendanceMap.get(subject.id);

    const typeWeight = EXAM_TYPE_WEIGHT[exam.type] + Math.round((exam.weightage ?? 20) * 0.2);
    const diffScore = subject.difficulty * 2.5;
    const attScore = attendancePenaltyBoost(att);

    const totalScore = Math.min(
      100,
      Math.round(proxScore + typeWeight + diffScore + attScore),
    );

    const weightSuffix = exam.weightage !== undefined ? ` (${exam.weightage}% weightage)` : '';
    const reasons: string[] = [
      daysUntil === 0
        ? `${exam.type.toUpperCase()} exam today`
        : `${exam.type.toUpperCase()} in ${daysUntil}d${weightSuffix}`,
    ];
    if (att?.isBelowTarget) {
      reasons.push(`${subject.code} attendance (${att.percentage}%) below target`);
    }
    if (subject.difficulty >= 4) {
      reasons.push(`difficulty ${subject.difficulty}/5`);
    }

    tasks.push({
      taskKey: `exm_${exam.id}`,
      kind: 'exam',
      title: `${subject.code} Prep: ${exam.title}`,
      subjectId: subject.id,
      subjectCode: subject.code,
      examId: exam.id,
      estimatedMinutes: exam.type === 'quiz' ? 60 : 120,
      score: totalScore,
      reason: reasons.join('; '),
    });
  }

  // Ensure subjects with low attendance or no active assignments/exams still get study coverage
  for (const subject of subjects) {
    const att = attendanceMap.get(subject.id);
    const needsAttendanceBoost = Boolean(att?.isBelowTarget);
    if (coveredSubjects.has(subject.id) && !needsAttendanceBoost) continue;

    const attScore = attendancePenaltyBoost(att);
    const diffScore = subject.difficulty * 3;
    const targetScore = Math.min(12, Math.round(subject.weeklyStudyTargetHours * 1.5));
    const totalScore = Math.min(100, Math.round(15 + attScore + diffScore + targetScore));

    const reasons: string[] = [];
    if (att?.isBelowTarget) {
      reasons.push(
        `Low attendance recovery (${att.percentage}% vs ${att.targetPercentage}% target)`,
      );
    } else {
      reasons.push(`Weekly ${subject.weeklyStudyTargetHours}h study goal`);
    }
    if (subject.difficulty >= 4) reasons.push(`difficulty ${subject.difficulty}/5`);

    tasks.push({
      taskKey: `sub_${subject.id}`,
      kind: 'catchup',
      title: `${subject.code}: Concept Review & Catch-up`,
      subjectId: subject.id,
      subjectCode: subject.code,
      estimatedMinutes: 60,
      score: totalScore,
      reason: reasons.join('; '),
    });
  }

  return tasks.sort((a, b) => b.score - a.score || a.estimatedMinutes - b.estimatedMinutes);
}
