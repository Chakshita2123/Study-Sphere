import { describe, expect, it } from 'vitest';
import {
  buildSessionAnalytics,
  computeStudyStreak,
  resolveSessionDateKey,
} from '../services/sessionAnalytics.pure';

const TZ = 'Asia/Kolkata';

describe('sessionAnalytics.pure', () => {
  it('buckets UTC timestamps accurately across the Asia/Kolkata midnight boundary', () => {
    // 18:29:59 UTC is 23:59:59 IST on Dec 4
    const beforeMidnightIst = resolveSessionDateKey(
      { startedAt: new Date('2026-12-04T18:29:59.000Z') },
      TZ,
    );
    // 18:30:00 UTC is 00:00:00 IST on Dec 5
    const afterMidnightIst = resolveSessionDateKey(
      { startedAt: new Date('2026-12-04T18:30:00.000Z') },
      TZ,
    );

    expect(beforeMidnightIst).toBe('2026-12-04');
    expect(afterMidnightIst).toBe('2026-12-05');

    const analytics = buildSessionAnalytics({
      todayKey: '2026-12-05',
      timeZone: TZ,
      days: 7,
      dailyTargetHours: 4,
      subjects: [
        { id: 's1', name: 'Operating Systems', code: 'CS301', color: '#4F46E5', weeklyStudyTargetHours: 5 },
      ],
      sessions: [
        { subjectId: 's1', durationMinutes: 45, startedAt: new Date('2026-12-04T18:29:59.000Z') },
        { subjectId: 's1', durationMinutes: 60, startedAt: new Date('2026-12-04T18:30:00.000Z') },
      ],
    });

    const dec4 = analytics.dailySeries.find((d) => d.dateKey === '2026-12-04');
    const dec5 = analytics.dailySeries.find((d) => d.dateKey === '2026-12-05');
    expect(dec4?.minutes).toBe(45);
    expect(dec5?.minutes).toBe(60);
    expect(analytics.bestDay?.dateKey).toBe('2026-12-05');
    expect(analytics.todayHours).toBe(1);
  });

  it('computes consecutive study streaks ending today or yesterday', () => {
    expect(computeStudyStreak(['2026-12-05', '2026-12-04', '2026-12-03'], '2026-12-05')).toBe(3);
    // Still active if studied yesterday and haven't logged today yet
    expect(computeStudyStreak(['2026-12-04', '2026-12-03', '2026-12-01'], '2026-12-05')).toBe(2);
    // Broken if neither today nor yesterday has a session
    expect(computeStudyStreak(['2026-12-03', '2026-12-02'], '2026-12-05')).toBe(0);
    expect(computeStudyStreak([], '2026-12-05')).toBe(0);
  });

  it('computes per-subject totals, target progress, and best day accurately', () => {
    const analytics = buildSessionAnalytics({
      todayKey: '2026-12-05',
      timeZone: TZ,
      days: 7,
      dailyTargetHours: 2,
      subjects: [
        { id: 's1', name: 'Operating Systems', code: 'CS301', color: '#4F46E5', weeklyStudyTargetHours: 4 },
        { id: 's2', name: 'DBMS', code: 'CS302', color: '#14B8A6', weeklyStudyTargetHours: 3 },
      ],
      sessions: [
        { subjectId: 's1', durationMinutes: 90, dateKey: '2026-12-03' },
        { subjectId: 's1', durationMinutes: 30, dateKey: '2026-12-05' },
        { subjectId: 's2', durationMinutes: 120, dateKey: '2026-12-04' },
        // Outside 7-day window: should contribute to streak if contiguous, not to 7d subject totals
        { subjectId: 's2', durationMinutes: 60, dateKey: '2026-11-20' },
      ],
    });

    expect(analytics.totalMinutes).toBe(240);
    expect(analytics.totalHours).toBe(4);
    expect(analytics.weeklyTargetHours).toBe(14);
    expect(analytics.todayProgressPct).toBe(25); // 0.5h / 2h
    expect(analytics.weeklyProgressPct).toBe(29); // Math.round((4/14)*100)
    expect(analytics.bestDay).toEqual({
      dateKey: '2026-12-04',
      label: 'Dec 4',
      minutes: 120,
      hours: 2,
    });
    expect(analytics.perSubject[0]).toMatchObject({
      subjectId: 's1',
      minutes: 120,
      hours: 2,
    });
    expect(analytics.perSubject[1]).toMatchObject({
      subjectId: 's2',
      minutes: 120,
      hours: 2,
    });
    expect(analytics.streakDays).toBe(3);
  });
});
