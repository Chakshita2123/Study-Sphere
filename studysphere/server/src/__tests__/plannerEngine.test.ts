import { describe, expect, it } from 'vitest';
import type { SubjectAttendanceSummary } from '@shared/types/domain';
import { packTasksIntoBlocks, recalculateBlockTimestamps } from '../services/plannerSchedule.service';
import { rankStudyTasks } from '../services/plannerScoring.service';

describe('Plan My Day deterministic scorer and packer', () => {
  const now = new Date('2026-12-02T10:00:00.000Z');
  const timeZone = 'Asia/Kolkata';

  const subjects = [
    { id: 's1', name: 'Operating Systems', code: 'CS301', difficulty: 5 as const, weeklyStudyTargetHours: 5 },
    { id: 's2', name: 'Database Systems', code: 'CS302', difficulty: 3 as const, weeklyStudyTargetHours: 4 },
    { id: 's3', name: 'Software Engineering', code: 'CS303', difficulty: 2 as const, weeklyStudyTargetHours: 2 },
  ];

  const attendance: SubjectAttendanceSummary[] = [
    {
      subjectId: 's1',
      subjectName: 'Operating Systems',
      subjectCode: 'CS301',
      color: '#6366f1',
      targetPercentage: 75,
      attended: 6,
      totalHeld: 10,
      percentage: 60,
      classesCanMiss: 0,
      classesMustAttend: 6,
      isBelowTarget: true,
    },
    {
      subjectId: 's2',
      subjectName: 'Database Systems',
      subjectCode: 'CS302',
      color: '#10b981',
      targetPercentage: 75,
      attended: 9,
      totalHeld: 10,
      percentage: 90,
      classesCanMiss: 2,
      classesMustAttend: 0,
      isBelowTarget: false,
    },
  ];

  it('ranks urgent + low-attendance + high-difficulty tasks ahead of low-priority later tasks', () => {
    const ranked = rankStudyTasks({
      now,
      timeZone,
      subjects,
      attendanceSummaries: attendance,
      assignments: [
        {
          id: 'a1',
          subjectId: 's3',
          title: 'SRS Draft',
          dueDate: new Date('2026-12-12T18:00:00.000Z'),
          priority: 'low',
          estimatedHours: 1,
        },
        {
          id: 'a2',
          subjectId: 's1',
          title: 'Deadlock Lab',
          dueDate: new Date('2026-12-03T18:00:00.000Z'),
          priority: 'high',
          estimatedHours: 2,
        },
      ],
      exams: [
        {
          id: 'e1',
          subjectId: 's2',
          title: 'DBMS Midsem',
          date: new Date('2026-12-04T04:00:00.000Z'),
          type: 'midsem',
          weightage: 30,
        },
      ],
    });

    expect(ranked.length).toBeGreaterThanOrEqual(3);
    expect(ranked[0]?.assignmentId).toBe('a2');
    expect(ranked[0]?.reason).toContain('attendance');
    expect(ranked[1]?.examId).toBe('e1');
  });

  it('packs tasks within availableHours budget with short breaks', () => {
    const ranked = rankStudyTasks({
      now,
      timeZone,
      subjects,
      attendanceSummaries: attendance,
      assignments: [
        {
          id: 'a2',
          subjectId: 's1',
          title: 'Deadlock Lab',
          dueDate: new Date('2026-12-03T18:00:00.000Z'),
          priority: 'high',
          estimatedHours: 2,
        },
        {
          id: 'a1',
          subjectId: 's2',
          title: 'ER Diagram',
          dueDate: new Date('2026-12-05T18:00:00.000Z'),
          priority: 'medium',
          estimatedHours: 1,
        },
      ],
      exams: [],
    });

    const { blocks } = packTasksIntoBlocks({
      rankedTasks: ranked,
      availableHours: 2.5, // 150 minutes
      startMinutes: 14 * 60, // 14:00
    });

    const totalMinutes = blocks.reduce((sum, b) => sum + b.durationMinutes, 0);
    expect(totalMinutes).toBeLessThanOrEqual(150);
    expect(blocks.some((b) => b.type === 'break')).toBe(true);
    expect(blocks[0]?.startTime).toBe('14:00');
  });

  it('recomputes contiguous timestamps cleanly after reordering', () => {
    const reordered = recalculateBlockTimestamps(
      [
        {
          blockId: 'b1',
          type: 'study',
          title: 'Task A',
          startTime: '00:00',
          endTime: '00:00',
          durationMinutes: 45,
          score: 70,
          reason: 'r1',
          status: 'pending',
        },
        {
          blockId: 'b2',
          type: 'break',
          title: 'Break',
          startTime: '00:00',
          endTime: '00:00',
          durationMinutes: 10,
          score: 0,
          reason: 'r2',
          status: 'pending',
        },
      ],
      9 * 60,
    );

    expect(reordered[0]?.startTime).toBe('09:00');
    expect(reordered[0]?.endTime).toBe('09:45');
    expect(reordered[1]?.startTime).toBe('09:45');
    expect(reordered[1]?.endTime).toBe('09:55');
  });
});
