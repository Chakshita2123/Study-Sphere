import { describe, expect, it } from 'vitest';
import type { SubjectAttendanceSummary } from '@shared/types/domain';
import { buildNextMoveItems, buildUrgentAlerts } from '../services/nextMove.service';

const TIME_ZONE = 'Asia/Kolkata';
// 2026-12-06 10:00 IST (04:30 UTC)
const NOW = new Date('2026-12-06T04:30:00.000Z');

const SUBJECTS = [
  {
    id: 'subj-cn',
    name: 'Computer Networks',
    code: 'CS302',
    color: '#14B8A6',
    difficulty: 4 as const,
    weeklyStudyTargetHours: 4,
  },
  {
    id: 'subj-dbms',
    name: 'Database Management Systems',
    code: 'CS301',
    color: '#0EA5E9',
    difficulty: 4 as const,
    weeklyStudyTargetHours: 4,
  },
  {
    id: 'subj-ai',
    name: 'Artificial Intelligence',
    code: 'CS304',
    color: '#8B5CF6',
    difficulty: 5 as const,
    weeklyStudyTargetHours: 4,
  },
  {
    id: 'subj-ds',
    name: 'Data Structures',
    code: 'CS201',
    color: '#4F46E5',
    difficulty: 3 as const,
    weeklyStudyTargetHours: 4,
  },
];

function makeAttendance(
  subjectId: string,
  code: string,
  percentage: number,
  target = 75,
  totalHeld = 20,
): SubjectAttendanceSummary {
  const isBelowTarget = percentage < target;
  return {
    subjectId,
    subjectName: code,
    subjectCode: code,
    color: '#4F46E5',
    targetPercentage: target,
    attended: Math.round((percentage / 100) * totalHeld),
    totalHeld,
    percentage,
    classesCanMiss: isBelowTarget ? 0 : 2,
    classesMustAttend: isBelowTarget ? 4 : 0,
    isBelowTarget,
  };
}

describe('nextMove.service', () => {
  it('ranks the top 3 items by Plan My Day score, deduplicates chunks, and builds reasons & actions', () => {
    const items = buildNextMoveItems({
      now: NOW,
      timeZone: TIME_ZONE,
      subjects: SUBJECTS,
      attendanceSummaries: [
        makeAttendance('subj-cn', 'CS302', 68, 75),
        makeAttendance('subj-dbms', 'CS301', 82, 75),
        makeAttendance('subj-ai', 'CS304', 85, 75),
        makeAttendance('subj-ds', 'CS201', 65, 75),
      ],
      assignments: [
        {
          id: 'asg-overdue',
          subjectId: 'subj-cn',
          title: 'TCP Congestion Lab',
          dueDate: new Date('2026-12-05T18:29:00.000Z'), // Yesterday IST
          priority: 'high',
          estimatedHours: 3, // Splits into 2 chunks in rankStudyTasks; must appear once here
        },
        {
          id: 'asg-tomorrow',
          subjectId: 'subj-ai',
          title: 'A* Search Implementation',
          dueDate: new Date('2026-12-07T18:29:00.000Z'), // Tomorrow IST
          priority: 'high',
          estimatedHours: 1.5,
        },
        {
          id: 'asg-later',
          subjectId: 'subj-dbms',
          title: '2PL Case Study',
          dueDate: new Date('2026-12-20T18:29:00.000Z'),
          priority: 'low',
          estimatedHours: 1,
        },
      ],
      exams: [
        {
          id: 'exam-dbms',
          subjectId: 'subj-dbms',
          title: 'DBMS Midsem',
          date: new Date('2026-12-07T04:00:00.000Z'), // Tomorrow IST
          type: 'midsem',
          weightage: 40,
        },
      ],
      limit: 3,
    });

    expect(items).toHaveLength(3);
    expect(items[0]?.id).toBe('asg:asg-overdue');
    expect(items[0]?.priority).toBe('high');
    expect(items[0]?.why).toContain('Overdue');
    expect(items[0]?.why).toContain('Attendance below target');
    expect(items[0]?.actionType).toBe('open_assignment');

    // No duplicate entries from the 3-hour chunked assignment
    expect(new Set(items.map((i) => i.id)).size).toBe(3);

    // Imminent weighted exam should rank in top 3 ahead of far-out low-priority assignment
    const examMove = items.find((i) => i.kind === 'exam');
    expect(examMove).toBeDefined();
    expect(examMove?.actionType).toBe('start_plan');
    expect(examMove?.why).toContain('Exam tomorrow');
  });

  it('surfaces low-attendance catch-up when a subject has no assignments or exams', () => {
    const items = buildNextMoveItems({
      now: NOW,
      timeZone: TIME_ZONE,
      subjects: [SUBJECTS[3]!],
      attendanceSummaries: [makeAttendance('subj-ds', 'CS201', 64, 75)],
      assignments: [],
      exams: [],
    });

    expect(items).toHaveLength(1);
    expect(items[0]?.kind).toBe('catchup');
    expect(items[0]?.why).toContain('Attendance below target');
    expect(items[0]?.actionType).toBe('start_plan');
  });

  it('returns urgent alerts only for overdue assignments, exams within 3 days, or attendance within 3% of target', () => {
    const safeAlerts = buildUrgentAlerts({
      now: NOW,
      timeZone: TIME_ZONE,
      subjects: SUBJECTS,
      attendanceSummaries: [
        makeAttendance('subj-cn', 'CS302', 85, 75),
        makeAttendance('subj-dbms', 'CS301', 80, 75),
      ],
      assignments: [
        {
          id: 'asg-safe',
          subjectId: 'subj-cn',
          title: 'Future Assignment',
          dueDate: new Date('2026-12-10T18:29:00.000Z'),
          priority: 'medium',
          estimatedHours: 1,
        },
      ],
      exams: [
        {
          id: 'exam-far',
          subjectId: 'subj-dbms',
          title: 'Quiz',
          date: new Date('2026-12-11T04:30:00.000Z'), // 5 days away -> not urgent
          type: 'quiz',
          weightage: 15,
        },
      ],
    });
    expect(safeAlerts).toEqual([]);

    const urgentAlerts = buildUrgentAlerts({
      now: NOW,
      timeZone: TIME_ZONE,
      subjects: SUBJECTS,
      attendanceSummaries: [
        makeAttendance('subj-dbms', 'CS301', 76, 75), // within 3% of 75% target
        makeAttendance('subj-ai', 'CS304', 85, 75), // safe
      ],
      assignments: [
        {
          id: 'asg-over',
          subjectId: 'subj-cn',
          title: 'Overdue Report',
          dueDate: new Date('2026-12-05T18:29:00.000Z'),
          priority: 'high',
          estimatedHours: 1,
        },
      ],
      exams: [
        {
          id: 'exam-soon',
          subjectId: 'subj-ai',
          title: 'AI Quiz',
          date: new Date('2026-12-08T04:30:00.000Z'), // 2 days away -> urgent
          type: 'quiz',
          weightage: 15,
        },
      ],
    });

    expect(urgentAlerts.map((a) => a.kind)).toEqual([
      'overdue_assignment',
      'imminent_exam',
      'attendance_risk',
    ]);
  });
});
