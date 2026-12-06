import mongoose from 'mongoose';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  computeRemainingMs,
  evaluateFocusRoundLogging,
  getNextPhaseTransition,
} from '@shared/lib/pomodoro';

const mockStudySessionFindOne = vi.fn();
const mockStudySessionCreate = vi.fn();
const mockSubjectExists = vi.fn();
const mockStudyPlanUpdateOne = vi.fn();
const mockFocusInterruptionFindOne = vi.fn();
const mockFocusInterruptionCreate = vi.fn();

vi.mock('../models/StudySession', () => ({
  StudySessionModel: {
    findOne: (...args: unknown[]) => mockStudySessionFindOne(...args),
    create: (...args: unknown[]) => mockStudySessionCreate(...args),
  },
  toStudySessionDto: (doc: {
    _id: mongoose.Types.ObjectId;
    userId: mongoose.Types.ObjectId;
    subjectId?: mongoose.Types.ObjectId;
    startedAt: Date;
    durationMinutes: number;
    dateKey: string;
    source: 'manual' | 'plan' | 'pomodoro';
    clientRoundId?: string;
    planId?: mongoose.Types.ObjectId;
    planBlockId?: string;
    note?: string;
    createdAt: Date;
    updatedAt: Date;
  }) => ({
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    ...(doc.subjectId ? { subjectId: doc.subjectId.toString() } : {}),
    startedAt: doc.startedAt.toISOString(),
    durationMinutes: doc.durationMinutes,
    dateKey: doc.dateKey,
    source: doc.source,
    ...(doc.clientRoundId ? { clientRoundId: doc.clientRoundId } : {}),
    ...(doc.planId ? { planId: doc.planId.toString() } : {}),
    ...(doc.planBlockId ? { planBlockId: doc.planBlockId } : {}),
    ...(doc.note ? { note: doc.note } : {}),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  }),
}));

vi.mock('../models/Subject', () => ({
  SubjectModel: {
    exists: (...args: unknown[]) => mockSubjectExists(...args),
  },
}));

vi.mock('../models/StudyPlan', () => ({
  StudyPlanModel: {
    updateOne: (...args: unknown[]) => mockStudyPlanUpdateOne(...args),
  },
}));

vi.mock('../models/User', () => ({
  UserModel: {},
}));

vi.mock('../models/FocusInterruption', () => ({
  FocusInterruptionModel: {
    findOne: (...args: unknown[]) => mockFocusInterruptionFindOne(...args),
    create: (...args: unknown[]) => mockFocusInterruptionCreate(...args),
  },
}));

import {
  createStudySession,
  recordFocusInterruption,
} from '../services/session.service';
import {
  buildSessionAnalytics,
  computeMostProductiveWindow,
} from '../services/sessionAnalytics.pure';

describe('pomodoro timer engine & idempotent logging', () => {
  const userId = new mongoose.Types.ObjectId().toString();
  const subjectId = new mongoose.Types.ObjectId().toString();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('computes remaining time from targetEndMs - nowMs so background/sleep stays accurate', () => {
    const start = 1_700_000_000_000;
    const targetEnd = start + 25 * 60_000;

    // 10 minutes elapsed while tab was suspended
    expect(
      computeRemainingMs({
        status: 'running',
        targetEndMs: targetEnd,
        remainingMs: 25 * 60_000,
        nowMs: start + 10 * 60_000,
      }),
    ).toBe(15 * 60_000);

    // Clamps to 0 after targetEnd passes
    expect(
      computeRemainingMs({
        status: 'running',
        targetEndMs: targetEnd,
        remainingMs: 25 * 60_000,
        nowMs: targetEnd + 30_000,
      }),
    ).toBe(0);

    // Returns stored remainingMs when paused
    expect(
      computeRemainingMs({
        status: 'paused',
        targetEndMs: null,
        remainingMs: 12 * 60_000,
        nowMs: start + 99 * 60_000,
      }),
    ).toBe(12 * 60_000);
  });

  it('transitions through 4 focus rounds and triggers a long break after the 4th', () => {
    // Round 1 -> short break
    const r1 = getNextPhaseTransition('focus', 0);
    expect(r1).toEqual({ nextPhase: 'short_break', nextRoundsInCycle: 1, focusCompleted: true });
    expect(getNextPhaseTransition(r1.nextPhase, r1.nextRoundsInCycle)).toEqual({
      nextPhase: 'focus',
      nextRoundsInCycle: 1,
      focusCompleted: false,
    });

    // Round 2 -> short break
    const r2 = getNextPhaseTransition('focus', 1);
    expect(r2).toEqual({ nextPhase: 'short_break', nextRoundsInCycle: 2, focusCompleted: true });

    // Round 3 -> short break
    const r3 = getNextPhaseTransition('focus', 2);
    expect(r3).toEqual({ nextPhase: 'short_break', nextRoundsInCycle: 3, focusCompleted: true });

    // Round 4 -> long break & cycle reset
    const r4 = getNextPhaseTransition('focus', 3);
    expect(r4).toEqual({ nextPhase: 'long_break', nextRoundsInCycle: 0, focusCompleted: true });
    expect(getNextPhaseTransition(r4.nextPhase, r4.nextRoundsInCycle)).toEqual({
      nextPhase: 'focus',
      nextRoundsInCycle: 0,
      focusCompleted: false,
    });
  });

  it('enforces minimum-duration logging rule for completed and early-skipped rounds', () => {
    // Completed 25m focus round logs 25m
    expect(
      evaluateFocusRoundLogging({
        phase: 'focus',
        totalDurationMs: 25 * 60_000,
        remainingMs: 0,
        skipped: false,
      }),
    ).toEqual({ shouldLog: true, durationMinutes: 25 });

    // 10s dev test round is below 5m minimum -> not logged
    expect(
      evaluateFocusRoundLogging({
        phase: 'focus',
        totalDurationMs: 10_000,
        remainingMs: 0,
        skipped: false,
      }),
    ).toEqual({ shouldLog: false, durationMinutes: 0 });

    // Early skip after 4m50s elapsed -> under 5m minimum -> not logged
    expect(
      evaluateFocusRoundLogging({
        phase: 'focus',
        totalDurationMs: 25 * 60_000,
        remainingMs: 25 * 60_000 - (4 * 60_000 + 50_000),
        skipped: true,
      }),
    ).toEqual({ shouldLog: false, durationMinutes: 0 });

    // Early skip after 11m30s elapsed -> logs whole 11 minutes
    expect(
      evaluateFocusRoundLogging({
        phase: 'focus',
        totalDurationMs: 25 * 60_000,
        remainingMs: 25 * 60_000 - (11 * 60_000 + 30_000),
        skipped: true,
      }),
    ).toEqual({ shouldLog: true, durationMinutes: 11 });

    // Break phases are never logged
    expect(
      evaluateFocusRoundLogging({
        phase: 'short_break',
        totalDurationMs: 15 * 60_000,
        remainingMs: 0,
        skipped: false,
      }),
    ).toEqual({ shouldLog: false, durationMinutes: 0 });
  });

  it('logs a pomodoro session idempotently by clientRoundId and handles duplicate-key races', async () => {
    const existingDoc = {
      _id: new mongoose.Types.ObjectId(),
      userId: new mongoose.Types.ObjectId(userId),
      subjectId: new mongoose.Types.ObjectId(subjectId),
      startedAt: new Date('2026-12-06T05:00:00.000Z'),
      durationMinutes: 25,
      dateKey: '2026-12-06',
      source: 'pomodoro' as const,
      clientRoundId: 'round-abc-1234',
      createdAt: new Date('2026-12-06T05:25:00.000Z'),
      updatedAt: new Date('2026-12-06T05:25:00.000Z'),
    };

    // First call finds existing session -> returns without creating a duplicate
    mockStudySessionFindOne.mockResolvedValueOnce(existingDoc);

    const first = await createStudySession(userId, 'Asia/Kolkata', {
      subjectId,
      durationMinutes: 25,
      source: 'pomodoro',
      clientRoundId: 'round-abc-1234',
    });

    expect(first.id).toBe(existingDoc._id.toString());
    expect(first.source).toBe('pomodoro');
    expect(mockStudySessionCreate).not.toHaveBeenCalled();

    // Concurrent race hits Mongo duplicate key (11000) -> recovers existing document cleanly
    mockStudySessionFindOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(existingDoc);
    mockSubjectExists.mockResolvedValueOnce(true);
    mockStudySessionCreate.mockRejectedValueOnce({ code: 11000 });

    const raced = await createStudySession(userId, 'Asia/Kolkata', {
      subjectId,
      durationMinutes: 25,
      source: 'pomodoro',
      clientRoundId: 'round-abc-1234',
    });

    expect(raced.id).toBe(existingDoc._id.toString());
    expect(mockStudySessionFindOne).toHaveBeenCalledTimes(3);
  });

  it('computes focusRoundsToday, weeklyFocusMinutes, and bestFocusDay in analytics', () => {
    const analytics = buildSessionAnalytics({
      sessions: [
        { durationMinutes: 25, dateKey: '2026-12-06', source: 'pomodoro' }, // subject-less pomodoro
        { subjectId, durationMinutes: 25, dateKey: '2026-12-06', source: 'pomodoro' },
        { subjectId, durationMinutes: 60, dateKey: '2026-12-05', source: 'pomodoro' },
        { subjectId, durationMinutes: 90, dateKey: '2026-12-04', source: 'manual' },
      ],
      subjects: [
        {
          id: subjectId,
          name: 'Data Structures',
          code: 'CS201',
          color: '#4F46E5',
          weeklyStudyTargetHours: 5,
        },
      ],
      todayKey: '2026-12-06',
      timeZone: 'Asia/Kolkata',
      days: 7,
      dailyTargetHours: 4,
    });

    expect(analytics.focusRoundsToday).toBe(2);
    expect(analytics.weeklyFocusMinutes).toBe(110);
    expect(analytics.bestFocusDay?.dateKey).toBe('2026-12-05');
    expect(analytics.bestFocusDay?.minutes).toBe(60);
    expect(analytics.totalMinutes).toBe(200);
    expect(analytics.averageFocusDurationMinutes).toBe(37);
    expect(analytics.weeklyConsistencyDays).toBe(3);
    expect(analytics.weeklyCompletedFocusRounds).toBe(3);
    expect(analytics.weeklyInterruptedFocusRounds).toBe(0);
    expect(analytics.mostProductiveWindow).toBeNull();
  });

  it('computes mostProductiveWindow over 30 days with >=5 sessions and IST midnight boundaries', () => {
    const todayKey = '2026-12-06';
    const timeZone = 'Asia/Kolkata';

    // Fewer than 5 sessions inside the 30-day window (2026-11-07..2026-12-06) -> null
    const underThreshold = computeMostProductiveWindow({
      sessions: [
        // 2026-11-06T18:29:00Z = 2026-11-06 23:59 IST -> outside 30-day window
        { durationMinutes: 90, startedAt: new Date('2026-11-06T18:29:00.000Z') },
        { durationMinutes: 30, startedAt: new Date('2026-12-05T13:00:00.000Z') }, // 6:30 PM IST
        { durationMinutes: 30, startedAt: new Date('2026-12-05T14:00:00.000Z') }, // 7:30 PM IST
        { durationMinutes: 30, startedAt: new Date('2026-12-06T13:00:00.000Z') }, // 6:30 PM IST
        { durationMinutes: 30, startedAt: new Date('2026-12-06T14:00:00.000Z') }, // 7:30 PM IST
      ],
      todayKey,
      timeZone,
    });
    expect(underThreshold).toBeNull();

    // Exact 30-day boundary: 2026-11-06T18:30:00Z = 2026-11-07 00:00 IST (12 AM - 3 AM)
    // Plus 2026-12-04T18:30:00Z = 2026-12-05 00:00 IST (12 AM - 3 AM) -> 12 AM - 3 AM wins (115 min vs 60 min)
    const istMidnightWinner = computeMostProductiveWindow({
      sessions: [
        { durationMinutes: 65, startedAt: new Date('2026-11-06T18:30:00.000Z') }, // Nov 7 00:00 IST
        { durationMinutes: 50, startedAt: new Date('2026-12-04T18:30:00.000Z') }, // Dec 5 00:00 IST
        { durationMinutes: 20, startedAt: new Date('2026-12-05T13:00:00.000Z') }, // Dec 5 18:30 IST
        { durationMinutes: 20, startedAt: new Date('2026-12-05T14:00:00.000Z') }, // Dec 5 19:30 IST
        { durationMinutes: 20, startedAt: new Date('2026-12-06T13:30:00.000Z') }, // Dec 6 19:00 IST
      ],
      todayKey,
      timeZone,
    });

    expect(istMidnightWinner).toEqual({
      label: '12 AM – 3 AM',
      startHour: 0,
      endHour: 3,
      minutes: 115,
    });
  });

  it('tracks interruptions separately and never changes study hours, consistency, or average focus duration', () => {
    const baseInput = {
      sessions: [
        {
          subjectId,
          durationMinutes: 50,
          dateKey: '2026-12-06',
          startedAt: new Date('2026-12-06T12:30:00.000Z'), // 6:00 PM IST
          source: 'pomodoro' as const,
        },
        {
          subjectId,
          durationMinutes: 25,
          dateKey: '2026-12-05',
          startedAt: new Date('2026-12-05T13:00:00.000Z'), // 6:30 PM IST
          source: 'pomodoro' as const,
        },
        {
          subjectId,
          durationMinutes: 90,
          dateKey: '2026-12-04',
          startedAt: new Date('2026-12-04T04:00:00.000Z'), // 9:30 AM IST (manual, ignored in focus avg)
          source: 'manual' as const,
        },
        {
          subjectId,
          durationMinutes: 45,
          dateKey: '2026-12-03',
          startedAt: new Date('2026-12-03T13:30:00.000Z'), // 7:00 PM IST
          source: 'pomodoro' as const,
        },
        {
          subjectId,
          durationMinutes: 40,
          dateKey: '2026-12-02',
          startedAt: new Date('2026-12-02T14:00:00.000Z'), // 7:30 PM IST
          source: 'pomodoro' as const,
        },
      ],
      subjects: [
        {
          id: subjectId,
          name: 'Data Structures',
          code: 'CS201',
          color: '#4F46E5',
          weeklyStudyTargetHours: 5,
        },
      ],
      todayKey: '2026-12-06',
      timeZone: 'Asia/Kolkata',
      days: 7,
      dailyTargetHours: 4,
    };

    const withoutInterruptions = buildSessionAnalytics(baseInput);
    const withInterruptions = buildSessionAnalytics({
      ...baseInput,
      interruptions: [
        { dateKey: '2026-12-06' },
        { dateKey: '2026-12-01' }, // within 7-day window (2026-11-30..2026-12-06), has no StudySession
        { dateKey: '2026-11-20' }, // older than 7 days, excluded from weekly count
      ],
    });

    expect(withInterruptions.totalMinutes).toBe(withoutInterruptions.totalMinutes);
    expect(withInterruptions.totalHours).toBe(withoutInterruptions.totalHours);
    expect(withInterruptions.todayHours).toBe(withoutInterruptions.todayHours);
    expect(withInterruptions.weeklyFocusMinutes).toBe(withoutInterruptions.weeklyFocusMinutes);
    expect(withInterruptions.weeklyConsistencyDays).toBe(5);
    expect(withInterruptions.averageFocusDurationMinutes).toBe(40); // (50+25+45+40)/4 = 40
    expect(withInterruptions.weeklyCompletedFocusRounds).toBe(4);
    expect(withInterruptions.weeklyInterruptedFocusRounds).toBe(2);
    expect(withInterruptions.mostProductiveWindow?.label).toBe('6 PM – 9 PM');
  });

  it('records focus interruptions idempotently per user and recovers from duplicate key errors', async () => {
    const userId = new mongoose.Types.ObjectId().toString();
    mockFocusInterruptionFindOne.mockReset();
    mockFocusInterruptionCreate.mockReset();
    mockSubjectExists.mockReset();

    const existingId = new mongoose.Types.ObjectId();
    mockFocusInterruptionFindOne.mockResolvedValueOnce({
      _id: existingId,
      dateKey: '2026-12-06',
      elapsedMinutes: 8,
      reason: 'reset',
    });

    const first = await recordFocusInterruption(userId, 'Asia/Kolkata', {
      clientRoundId: 'round-int-1',
      elapsedMinutes: 8,
      dateKey: '2026-12-06',
      reason: 'reset',
    });

    expect(first).toEqual({
      id: existingId.toString(),
      dateKey: '2026-12-06',
      elapsedMinutes: 8,
      reason: 'reset',
    });
    expect(mockFocusInterruptionFindOne).toHaveBeenCalledWith({
      userId,
      clientRoundId: 'round-int-1',
    });
    expect(mockFocusInterruptionCreate).not.toHaveBeenCalled();

    // Concurrent duplicate-key write recovery scoped by userId + clientRoundId
    const recoveredId = new mongoose.Types.ObjectId();
    mockFocusInterruptionFindOne.mockResolvedValueOnce(null);
    mockFocusInterruptionCreate.mockRejectedValueOnce({ code: 11000 });
    mockFocusInterruptionFindOne.mockResolvedValueOnce({
      _id: recoveredId,
      dateKey: '2026-12-06',
      elapsedMinutes: 12,
      reason: 'skipped',
    });

    const recovered = await recordFocusInterruption(userId, 'Asia/Kolkata', {
      clientRoundId: 'round-int-2',
      elapsedMinutes: 12,
      dateKey: '2026-12-06',
      reason: 'skipped',
    });

    expect(recovered).toEqual({
      id: recoveredId.toString(),
      dateKey: '2026-12-06',
      elapsedMinutes: 12,
      reason: 'skipped',
    });
    expect(mockFocusInterruptionFindOne).toHaveBeenLastCalledWith({
      userId,
      clientRoundId: 'round-int-2',
    });
  });
});
