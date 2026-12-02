import { describe, expect, it } from 'vitest';
import type { ApiSuccessResponse } from '@shared/types/api';
import {
  diffCalendarDaysInTimezone,
  diffDateKeys,
  getDateKeyInTimezone,
  getDayOfWeekInTimezone,
  shiftDateKey,
} from '../utils/timezone';

describe('shared alias and timezone utilities', () => {
  it('resolves @shared types cleanly', () => {
    const sample: ApiSuccessResponse<{ ok: boolean }> = {
      success: true,
      data: { ok: true },
    };
    expect(sample.success).toBe(true);
    expect(sample.data.ok).toBe(true);
  });

  it('computes Asia/Kolkata date key across UTC midnight boundary', () => {
    // 2026-12-02 20:00 UTC is 2026-12-03 01:30 IST (+05:30)
    const utcDate = new Date('2026-12-02T20:00:00.000Z');
    expect(getDateKeyInTimezone(utcDate, 'Asia/Kolkata')).toBe('2026-12-03');
    expect(getDateKeyInTimezone(utcDate, 'UTC')).toBe('2026-12-02');
    expect(getDayOfWeekInTimezone(utcDate, 'Asia/Kolkata')).toBe(4); // Thursday
  });

  it('computes calendar day differences accurately', () => {
    const now = new Date('2026-12-02T19:30:00.000Z'); // 2026-12-03 01:00 IST
    const due = new Date('2026-12-04T18:29:00.000Z'); // 2026-12-04 23:59 IST
    expect(diffCalendarDaysInTimezone(now, due, 'Asia/Kolkata')).toBe(1);
    expect(diffDateKeys('2026-12-03', '2026-12-01')).toBe(-2);
    expect(shiftDateKey('2026-12-02', -6)).toBe('2026-11-26');
  });
});
