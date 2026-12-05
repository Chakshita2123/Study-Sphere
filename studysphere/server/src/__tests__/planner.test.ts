import { describe, expect, it } from 'vitest';
import type { SubjectAttendanceSummary } from '@shared/types/domain';
import { applyGeminiRefinementOutput } from '../services/gemini.service';
import {
  computeFreeWindows,
  packTasksIntoBlocks,
  parseHHmmToMinutes,
} from '../services/plannerSchedule.service';
import { rankStudyTasks, SCORING_WEIGHTS } from '../services/plannerScoring.service';

const NOW = new Date('2026-12-04T04:30:00.000Z'); // 10:00 IST
const TZ = 'Asia/Kolkata';

function makeSubject(id: string, code: string, difficulty: 1 | 2 | 3 | 4 | 5 = 3) {
  return {
    id,
    name: `Subject ${code}`,
    code,
    difficulty,
    weeklyStudyTargetHours: 4,
  };
}

function makeAttendance(
  subjectId: string,
  subjectCode: string,
  isBelowTarget: boolean,
  percentage = isBelowTarget ? 60 : 85,
): SubjectAttendanceSummary {
  return {
    subjectId,
    subjectName: `Subject ${subjectCode}`,
    subjectCode,
    color: '#4F46E5',
    targetPercentage: 75,
    attended: isBelowTarget ? 6 : 17,
    totalHeld: isBelowTarget ? 10 : 20,
    percentage,
    classesCanMiss: isBelowTarget ? 0 : 2,
    classesMustAttend: isBelowTarget ? 6 : 0,
    isBelowTarget,
  };
}

describe('plannerScoring.service (rankStudyTasks)', () => {
  it('scores overdue assignments above assignments due in a week and includes breakdown', () => {
    const subjects = [makeSubject('s1', 'CS301', 3)];
    const tasks = rankStudyTasks({
      now: NOW,
      timeZone: TZ,
      subjects,
      attendanceSummaries: [],
      assignments: [
        {
          id: 'a-week',
          subjectId: 's1',
          title: 'Next week problem set',
          dueDate: new Date('2026-12-11T18:29:00.000Z'),
          priority: 'medium',
          estimatedHours: 1,
        },
        {
          id: 'a-overdue',
          subjectId: 's1',
          title: 'Overdue lab',
          dueDate: new Date('2026-12-03T18:29:00.000Z'),
          priority: 'medium',
          estimatedHours: 1,
        },
      ],
      exams: [],
    });

    expect(tasks.map((t) => t.assignmentId)).toEqual(['a-overdue', 'a-week']);
    expect(tasks[0]!.score).toBeGreaterThan(tasks[1]!.score);
    expect(tasks[0]!.scoreBreakdown.deadlineUrgency).toBe(SCORING_WEIGHTS.deadlineUrgency);
  });

  it('raises revision score for near high-weight exams vs distant low-weight exams', () => {
    const subjects = [makeSubject('s1', 'OS', 3), makeSubject('s2', 'ECO', 3)];
    const tasks = rankStudyTasks({
      now: NOW,
      timeZone: TZ,
      subjects,
      attendanceSummaries: [],
      assignments: [],
      exams: [
        {
          id: 'ex-distant',
          subjectId: 's2',
          title: 'Distant quiz',
          date: new Date('2026-12-20T04:30:00.000Z'),
          type: 'quiz',
          weightage: 10,
        },
        {
          id: 'ex-near',
          subjectId: 's1',
          title: 'Tomorrow midsem',
          date: new Date('2026-12-05T04:30:00.000Z'),
          type: 'midsem',
          weightage: 40,
        },
      ],
    });

    const near = tasks.find((t) => t.examId === 'ex-near');
    const distant = tasks.find((t) => t.examId === 'ex-distant');
    expect(near).toBeDefined();
    expect(distant).toBeDefined();
    expect(near!.taskRef).toBe('revision');
    expect(near!.score).toBeGreaterThan(distant!.score);
    expect(near!.scoreBreakdown.examProximityWeight).toBeGreaterThan(
      distant!.scoreBreakdown.examProximityWeight,
    );
  });

  it('boosts score for subjects below their attendance target', () => {
    const subjects = [makeSubject('s1', 'LOW', 3), makeSubject('s2', 'SAFE', 3)];
    const tasks = rankStudyTasks({
      now: NOW,
      timeZone: TZ,
      subjects,
      attendanceSummaries: [
        makeAttendance('s1', 'LOW', true, 62),
        makeAttendance('s2', 'SAFE', false, 88),
      ],
      assignments: [
        {
          id: 'a-safe',
          subjectId: 's2',
          title: 'Safe sheet',
          dueDate: new Date('2026-12-07T18:29:00.000Z'),
          priority: 'medium',
          estimatedHours: 1,
        },
        {
          id: 'a-low',
          subjectId: 's1',
          title: 'Low attendance sheet',
          dueDate: new Date('2026-12-07T18:29:00.000Z'),
          priority: 'medium',
          estimatedHours: 1,
        },
      ],
      exams: [],
    });

    expect(tasks[0]!.subjectId).toBe('s1');
    expect(tasks[0]!.scoreBreakdown.attendanceRisk).toBeGreaterThan(0);
    expect(tasks[1]!.scoreBreakdown.attendanceRisk).toBe(0);
  });

  it('splits assignments longer than 2 hours into chunks of at most 90 minutes', () => {
    const subjects = [makeSubject('s1', 'CS', 3)];
    const tasks = rankStudyTasks({
      now: NOW,
      timeZone: TZ,
      subjects,
      attendanceSummaries: [],
      assignments: [
        {
          id: 'a-big',
          subjectId: 's1',
          title: 'Compiler project',
          dueDate: new Date('2026-12-06T18:29:00.000Z'),
          priority: 'high',
          estimatedHours: 3, // 180 min -> 2 chunks of 90 min
        },
      ],
      exams: [],
    });

    expect(tasks).toHaveLength(2);
    expect(tasks.every((t) => t.estimatedMinutes <= 90)).toBe(true);
  });

  it('decays deadline urgency monotonically over 14 days and applies exam boost to subject assignments', () => {
    const subjects = [makeSubject('s1', 'CS301', 3), makeSubject('s2', 'CS302', 3)];
    const tasks = rankStudyTasks({
      now: NOW,
      timeZone: TZ,
      subjects,
      attendanceSummaries: [],
      assignments: [
        {
          id: 'a-1d',
          subjectId: 's2',
          title: 'Due tomorrow',
          dueDate: new Date('2026-12-05T10:00:00.000Z'),
          priority: 'medium',
          estimatedHours: 1,
        },
        {
          id: 'a-2d',
          subjectId: 's2',
          title: 'Due in 2 days',
          dueDate: new Date('2026-12-06T10:00:00.000Z'),
          priority: 'medium',
          estimatedHours: 1,
        },
        {
          id: 'a-7d',
          subjectId: 's2',
          title: 'Due in 7 days',
          dueDate: new Date('2026-12-11T10:00:00.000Z'),
          priority: 'medium',
          estimatedHours: 1,
        },
        {
          id: 'a-exam-subj',
          subjectId: 's1',
          title: 'Assignment in exam subject',
          dueDate: new Date('2026-12-11T10:00:00.000Z'),
          priority: 'medium',
          estimatedHours: 1,
        },
      ],
      exams: [
        {
          id: 'ex-s1',
          subjectId: 's1',
          title: 'CS301 Endsem',
          date: new Date('2026-12-06T04:30:00.000Z'),
          type: 'endsem',
          weightage: 50,
        },
      ],
    });

    const d1 = tasks.find((t) => t.assignmentId === 'a-1d')!;
    const d2 = tasks.find((t) => t.assignmentId === 'a-2d')!;
    const d7 = tasks.find((t) => t.assignmentId === 'a-7d')!;
    const examSubjAsg = tasks.find((t) => t.assignmentId === 'a-exam-subj')!;

    expect(d1.scoreBreakdown.deadlineUrgency).toBeGreaterThan(d2.scoreBreakdown.deadlineUrgency);
    expect(d2.scoreBreakdown.deadlineUrgency).toBeGreaterThan(d7.scoreBreakdown.deadlineUrgency);
    expect(examSubjAsg.scoreBreakdown.examProximityWeight).toBeGreaterThan(0);
    expect(examSubjAsg.score).toBeGreaterThan(d7.score);
  });
});

describe('plannerSchedule.service (packTasksIntoBlocks)', () => {
  it('avoids class slots and past times and respects availableHours', () => {
    const ranked = rankStudyTasks({
      now: NOW,
      timeZone: TZ,
      subjects: [makeSubject('s1', 'CS301', 4)],
      attendanceSummaries: [],
      assignments: [
        {
          id: 'a1',
          subjectId: 's1',
          title: 'Lab 1',
          dueDate: new Date('2026-12-05T18:29:00.000Z'),
          priority: 'high',
          estimatedHours: 1.5,
        },
        {
          id: 'a2',
          subjectId: 's1',
          title: 'Lab 2',
          dueDate: new Date('2026-12-06T18:29:00.000Z'),
          priority: 'medium',
          estimatedHours: 1.5,
        },
      ],
      exams: [],
    });

    // Current time 10:00 (600m); class occupies 10:30–11:30
    const result = packTasksIntoBlocks({
      rankedTasks: ranked,
      availableHours: 2,
      startMinutes: 10 * 60,
      endOfDayMinutes: 18 * 60,
      classSlots: [{ startTime: '10:30', endTime: '11:30' }],
      mood: 'normal',
    });

    const studyBlocks = result.blocks.filter((b) => b.type === 'study');
    const totalStudyMin = studyBlocks.reduce((sum, b) => sum + b.durationMinutes, 0);
    expect(totalStudyMin).toBeLessThanOrEqual(120);

    for (const block of result.blocks) {
      const s = parseHHmmToMinutes(block.startTime);
      const e = parseHHmmToMinutes(block.endTime);
      expect(s).toBeGreaterThanOrEqual(10 * 60);
      // Never overlaps 10:30 (630) - 11:30 (690)
      const overlapsClass = s < 690 && 630 < e;
      expect(overlapsClass).toBe(false);
    }
  });

  it('caps tired mood blocks at 45 minutes and schedules lighter tasks first', () => {
    const ranked = rankStudyTasks({
      now: NOW,
      timeZone: TZ,
      subjects: [makeSubject('s-hard', 'HARD', 5), makeSubject('s-easy', 'EASY', 1)],
      attendanceSummaries: [],
      assignments: [
        {
          id: 'a-hard',
          subjectId: 's-hard',
          title: 'Hard theory',
          dueDate: new Date('2026-12-06T18:29:00.000Z'),
          priority: 'medium',
          estimatedHours: 1.5,
        },
        {
          id: 'a-easy',
          subjectId: 's-easy',
          title: 'Light reading',
          dueDate: new Date('2026-12-06T18:29:00.000Z'),
          priority: 'medium',
          estimatedHours: 1.5,
        },
      ],
      exams: [],
    });

    const result = packTasksIntoBlocks({
      rankedTasks: ranked,
      availableHours: 3,
      startMinutes: 14 * 60,
      mood: 'tired',
    });

    const studyBlocks = result.blocks.filter((b) => b.type === 'study');
    expect(studyBlocks.length).toBeGreaterThan(0);
    expect(studyBlocks.every((b) => b.durationMinutes <= 45)).toBe(true);
    expect(studyBlocks[0]!.subjectId).toBe('s-easy');
  });

  it('puts overflow tasks in unscheduled with a clear reason', () => {
    const ranked = rankStudyTasks({
      now: NOW,
      timeZone: TZ,
      subjects: [makeSubject('s1', 'CS301', 3)],
      attendanceSummaries: [],
      assignments: [
        {
          id: 'a1',
          subjectId: 's1',
          title: 'Task 1',
          dueDate: new Date('2026-12-05T18:29:00.000Z'),
          priority: 'high',
          estimatedHours: 2,
        },
        {
          id: 'a2',
          subjectId: 's1',
          title: 'Task 2',
          dueDate: new Date('2026-12-06T18:29:00.000Z'),
          priority: 'low',
          estimatedHours: 2,
        },
      ],
      exams: [],
    });

    const result = packTasksIntoBlocks({
      rankedTasks: ranked,
      availableHours: 1, // Only 60m budget for 240m of tasks
      startMinutes: 10 * 60,
      mood: 'normal',
    });

    expect(result.unscheduled.length).toBeGreaterThan(0);
    expect(result.unscheduled[0]!.reason.length).toBeGreaterThan(0);
  });

  it('supports energetic mood up to 90m blocks, inserts 10m breaks after 60+m, and preserves full duration on splits', () => {
    const ranked = rankStudyTasks({
      now: NOW,
      timeZone: TZ,
      subjects: [makeSubject('s-hard', 'HARD', 5), makeSubject('s-easy', 'EASY', 1)],
      attendanceSummaries: [],
      assignments: [
        {
          id: 'a-easy',
          subjectId: 's-easy',
          title: 'Easy reading',
          dueDate: new Date('2026-12-06T18:29:00.000Z'),
          priority: 'medium',
          estimatedHours: 1.25, // 75m
        },
        {
          id: 'a-hard',
          subjectId: 's-hard',
          title: 'Hard systems',
          dueDate: new Date('2026-12-06T18:29:00.000Z'),
          priority: 'medium',
          estimatedHours: 1.5, // 90m
        },
      ],
      exams: [],
    });

    const energetic = packTasksIntoBlocks({
      rankedTasks: ranked,
      availableHours: 4,
      startMinutes: 10 * 60,
      mood: 'energetic',
    });

    const energeticStudy = energetic.blocks.filter((b) => b.type === 'study');
    const energeticBreaks = energetic.blocks.filter((b) => b.type === 'break');
    expect(energeticStudy[0]!.subjectId).toBe('s-hard');
    expect(energeticStudy[0]!.durationMinutes).toBe(90);
    expect(energeticBreaks.some((b) => b.durationMinutes === 10)).toBe(true);

    // Normal mood (max 60m) with a 75m task splits cleanly into 50m + 25m without dropping 15m
    const normal = packTasksIntoBlocks({
      rankedTasks: ranked.filter((t) => t.assignmentId === 'a-easy'),
      availableHours: 2,
      startMinutes: 10 * 60,
      mood: 'normal',
    });

    const normalStudyMin = normal.blocks
      .filter((b) => b.type === 'study')
      .reduce((sum, b) => sum + b.durationMinutes, 0);
    expect(normalStudyMin).toBe(75);
    expect(normal.unscheduled).toHaveLength(0);
  });
});

describe('gemini.service validation (applyGeminiRefinementOutput)', () => {
  const freeWindows = computeFreeWindows({
    startMinutes: 10 * 60,
    endOfDayMinutes: 18 * 60,
    classSlots: [{ startTime: '11:30', endTime: '12:30' }],
  });

  const baseBlocks = [
    {
      blockId: 'blk_1',
      type: 'study' as const,
      taskRef: 'assignment' as const,
      title: 'CS301: Deadlock Lab',
      subjectId: 's1',
      startTime: '10:00',
      endTime: '11:00',
      durationMinutes: 60,
      score: 85,
      reason: 'Deterministic deadline urgency.',
      status: 'pending' as const,
    },
    {
      blockId: 'blk_2',
      type: 'study' as const,
      taskRef: 'revision' as const,
      title: 'CS302 Revision',
      subjectId: 's2',
      startTime: '12:30',
      endTime: '13:15',
      durationMinutes: 45,
      score: 65,
      reason: 'Deterministic exam proximity.',
      status: 'pending' as const,
    },
  ];

  it('falls back safely on invalid JSON', () => {
    const res = applyGeminiRefinementOutput({
      rawText: 'not valid json {{{',
      blocks: baseBlocks,
      freeWindows,
      availableHours: 3,
      mood: 'normal',
    });

    expect(res.aiStatus).toBe('fallback');
    expect(res.usedFallback).toBe(true);
    expect(res.blocks).toEqual(baseBlocks);
  });

  it('ignores unknown blockIds and constraint-breaking adjustments while keeping valid rationales', () => {
    const res = applyGeminiRefinementOutput({
      rawText: JSON.stringify({
        summary: 'Focused morning block on CS301 followed by CS302 revision.',
        rationales: [
          { blockId: 'blk_1', reason: 'High urgency overdue lab.' },
          { blockId: 'blk_unknown', reason: 'Hallucinated block.' },
        ],
        adjustments: [
          { type: 'swap', blockIdA: 'blk_1', blockIdB: 'blk_nonexistent' },
          { type: 'shorten', blockId: 'blk_2', durationMinutes: 30 },
        ],
      }),
      blocks: baseBlocks,
      freeWindows,
      availableHours: 3,
      mood: 'normal',
    });

    expect(res.aiStatus).toBe('ok');
    expect(res.usedFallback).toBe(false);
    expect(res.blocks).toHaveLength(2); // No hallucinated block added
    expect(res.blocks[0]!.reason).toBe('High urgency overdue lab.');
    // Shorten adjustment applied validly to blk_2
    expect(res.blocks[1]!.durationMinutes).toBe(30);
    // Original deterministic reason preserved for blk_2 since Gemini didn't supply a rationale for blk_2
    expect(res.blocks[1]!.reason).toBe('Deterministic exam proximity.');
  });

  it('ignores malformed adjustment entries without discarding valid rationales or valid adjustments', () => {
    const res = applyGeminiRefinementOutput({
      rawText: JSON.stringify({
        summary: 'Kept valid ordering while ignoring malformed adjustment suggestions.',
        rationales: [{ blockId: 'blk_1', reason: 'Urgent deadline takes priority.' }],
        adjustments: [
          { type: 'invent_task', title: 'Hallucinated' },
          { type: 'shorten', blockId: 'blk_1', durationMinutes: 10 }, // < 25 min invalid
          { type: 'swap', blockIdA: 'blk_1', blockIdB: 'blk_2' },
        ],
      }),
      blocks: baseBlocks,
      freeWindows,
      availableHours: 3,
      mood: 'normal',
    });

    expect(res.aiStatus).toBe('ok');
    expect(res.usedFallback).toBe(false);
    const study = res.blocks.filter((b) => b.type === 'study');
    expect(study.map((b) => b.blockId)).toEqual(['blk_2', 'blk_1']);
    expect(study[1]!.reason).toBe('Urgent deadline takes priority.');
  });
});
