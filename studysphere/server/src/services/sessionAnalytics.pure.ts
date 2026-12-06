import type {
  SessionAnalyticsDto,
  SubjectStudyBreakdown,
  WeeklyStudyDayPoint,
} from '@shared/types/domain';
import { getDateKeyInTimezone, shiftDateKey } from '../utils/timezone';

export interface AnalyticsSubjectInput {
  id: string;
  name: string;
  code: string;
  color: string;
  weeklyStudyTargetHours: number;
}

export interface AnalyticsSessionInput {
  subjectId?: string;
  durationMinutes: number;
  dateKey?: string;
  startedAt?: Date;
  source?: 'manual' | 'plan' | 'pomodoro';
}

function formatDayLabel(dateKey: string): string {
  const [y = 1970, m = 1, d = 1] = dateKey.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
  }).format(utc);
}

/**
 * Resolves a session's calendar date key in the target timezone (e.g. Asia/Kolkata).
 * Prefers `startedAt` when present so UTC timestamps near midnight bucket into the right IST day.
 */
export function resolveSessionDateKey(
  session: Pick<AnalyticsSessionInput, 'dateKey' | 'startedAt'>,
  timeZone: string,
): string | null {
  if (session.dateKey) {
    return session.dateKey;
  }
  if (session.startedAt) {
    return getDateKeyInTimezone(session.startedAt, timeZone);
  }
  return null;
}

/**
 * Computes consecutive active study days ending today (or yesterday if nothing logged today yet).
 */
export function computeStudyStreak(activeDateKeys: Iterable<string>, todayKey: string): number {
  const activeSet = new Set(activeDateKeys);
  let streakDays = 0;
  let cursorKey = activeSet.has(todayKey) ? todayKey : shiftDateKey(todayKey, -1);

  while (activeSet.has(cursorKey) && streakDays < 365) {
    streakDays += 1;
    cursorKey = shiftDateKey(cursorKey, -1);
  }

  return streakDays;
}

/**
 * Buckets study sessions into a contiguous daily series ending on `todayKey`
 * and computes per-subject totals, targets, best day, and streak.
 */
export function buildSessionAnalytics(params: {
  sessions: AnalyticsSessionInput[];
  subjects: AnalyticsSubjectInput[];
  todayKey: string;
  timeZone: string;
  days: number;
  dailyTargetHours: number;
  historicalActiveDateKeys?: Iterable<string>;
}): SessionAnalyticsDto {
  const {
    sessions,
    subjects,
    todayKey,
    timeZone,
    days,
    dailyTargetHours,
    historicalActiveDateKeys,
  } = params;

  const startKey = shiftDateKey(todayKey, -(days - 1));
  const minutesByDate = new Map<string, number>();
  const focusMinutesByDate = new Map<string, number>();
  const minutesBySubject = new Map<string, number>();
  const allActiveDates = new Set<string>(historicalActiveDateKeys ?? []);
  let focusRoundsToday = 0;

  for (const session of sessions) {
    const key = resolveSessionDateKey(session, timeZone);
    if (!key) continue;
    allActiveDates.add(key);

    if (key >= startKey && key <= todayKey) {
      minutesByDate.set(key, (minutesByDate.get(key) ?? 0) + session.durationMinutes);
      if (session.subjectId) {
        minutesBySubject.set(
          session.subjectId,
          (minutesBySubject.get(session.subjectId) ?? 0) + session.durationMinutes,
        );
      }
      if (session.source === 'pomodoro') {
        focusMinutesByDate.set(key, (focusMinutesByDate.get(key) ?? 0) + session.durationMinutes);
        if (key === todayKey) {
          focusRoundsToday += 1;
        }
      }
    }
  }

  const dailySeries: WeeklyStudyDayPoint[] = [];
  let totalMinutes = 0;
  let bestDay: WeeklyStudyDayPoint | null = null;
  let bestFocusDay: WeeklyStudyDayPoint | null = null;

  for (let offset = -(days - 1); offset <= 0; offset += 1) {
    const key = shiftDateKey(todayKey, offset);
    const mins = minutesByDate.get(key) ?? 0;
    const focusMins = focusMinutesByDate.get(key) ?? 0;
    totalMinutes += mins;
    const point: WeeklyStudyDayPoint = {
      dateKey: key,
      label: formatDayLabel(key),
      minutes: mins,
      hours: Math.round((mins / 60) * 100) / 100,
    };
    dailySeries.push(point);

    if (mins > 0 && (!bestDay || mins > bestDay.minutes)) {
      bestDay = point;
    }
    if (focusMins > 0 && (!bestFocusDay || focusMins > bestFocusDay.minutes)) {
      bestFocusDay = {
        dateKey: key,
        label: formatDayLabel(key),
        minutes: focusMins,
        hours: Math.round((focusMins / 60) * 100) / 100,
      };
    }
  }

  const perSubject: SubjectStudyBreakdown[] = subjects
    .map((subj) => {
      const mins = minutesBySubject.get(subj.id) ?? 0;
      return {
        subjectId: subj.id,
        subjectName: subj.name,
        subjectCode: subj.code,
        color: subj.color,
        minutes: mins,
        hours: Math.round((mins / 60) * 100) / 100,
        weeklyTargetHours: subj.weeklyStudyTargetHours,
      };
    })
    .sort((a, b) => b.minutes - a.minutes);

  const totalHours = Math.round((totalMinutes / 60) * 100) / 100;
  const todayMinutes = minutesByDate.get(todayKey) ?? 0;
  const todayHours = Math.round((todayMinutes / 60) * 100) / 100;
  const safeDailyTarget = Math.max(0.5, dailyTargetHours);
  const weeklyTargetHours = Math.round(safeDailyTarget * 7 * 10) / 10;

  // Compute current week (last 7 days) progress even when viewing 14d/30d
  const last7StartKey = shiftDateKey(todayKey, -6);
  let last7Minutes = 0;
  let weeklyFocusMinutes = 0;
  for (const point of dailySeries) {
    if (point.dateKey >= last7StartKey && point.dateKey <= todayKey) {
      last7Minutes += point.minutes;
      weeklyFocusMinutes += focusMinutesByDate.get(point.dateKey) ?? 0;
    }
  }
  const last7Hours = last7Minutes / 60;

  const todayProgressPct = Math.min(100, Math.round((todayHours / safeDailyTarget) * 100));
  const weeklyProgressPct = Math.min(100, Math.round((last7Hours / weeklyTargetHours) * 100));
  const streakDays = computeStudyStreak(allActiveDates, todayKey);

  return {
    days,
    totalMinutes,
    totalHours,
    todayHours,
    dailyTargetHours: safeDailyTarget,
    weeklyTargetHours,
    todayProgressPct,
    weeklyProgressPct,
    streakDays,
    bestDay,
    focusRoundsToday,
    weeklyFocusMinutes,
    bestFocusDay,
    dailySeries,
    perSubject,
  };
}
