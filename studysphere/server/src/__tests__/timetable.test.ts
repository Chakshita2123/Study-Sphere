import { describe, expect, it } from 'vitest';
import {
  findOverlappingSlot,
  parseTimeToMinutes,
  selectTodaysClasses,
  slotsOverlap,
} from '../utils/timetableHelpers';

describe('timetableHelpers overlap detection', () => {
  it('parses HH:mm strings into minutes since midnight', () => {
    expect(parseTimeToMinutes('00:00')).toBe(0);
    expect(parseTimeToMinutes('09:30')).toBe(570);
    expect(parseTimeToMinutes('23:59')).toBe(1439);
  });

  it('allows adjacent back-to-back slots without flagging overlap', () => {
    expect(slotsOverlap('09:00', '10:00', '10:00', '11:00')).toBe(false);
    expect(slotsOverlap('10:00', '11:00', '09:00', '10:00')).toBe(false);
  });

  it('detects partial, contained, and identical overlaps', () => {
    expect(slotsOverlap('09:00', '10:30', '10:00', '11:00')).toBe(true);
    expect(slotsOverlap('09:00', '12:00', '10:00', '11:00')).toBe(true);
    expect(slotsOverlap('10:15', '10:45', '10:00', '11:00')).toBe(true);
    expect(slotsOverlap('09:00', '10:00', '09:00', '10:00')).toBe(true);
  });

  it('ignores the slot being edited when checking for overlaps', () => {
    const existing = [
      { id: 'slot-1', startTime: '09:00', endTime: '10:00' },
      { id: 'slot-2', startTime: '11:00', endTime: '12:00' },
    ];

    expect(findOverlappingSlot(existing, '09:00', '10:30', 'slot-1')).toBeNull();
    expect(findOverlappingSlot(existing, '09:30', '11:15', 'slot-1')?.id).toBe('slot-2');
    expect(findOverlappingSlot(existing, '10:00', '11:00')).toBeNull();
  });
});

describe('selectTodaysClasses (Asia/Kolkata)', () => {
  it('filters by today weekday in Asia/Kolkata across UTC midnight and sorts chronologically', () => {
    // 2026-12-03T19:00:00Z == 2026-12-04 00:30 IST (Friday = dayOfWeek 5), whereas in UTC it is Thursday (4)
    const now = new Date('2026-12-03T19:00:00.000Z');
    const slots = [
      { id: 'thu', dayOfWeek: 4 as const, startTime: '10:00' },
      { id: 'fri-late', dayOfWeek: 5 as const, startTime: '14:00' },
      { id: 'fri-early', dayOfWeek: 5 as const, startTime: '09:00' },
      { id: 'fri-mid', dayOfWeek: 5 as const, startTime: '11:30' },
    ];

    const today = selectTodaysClasses(slots, now, 'Asia/Kolkata');
    expect(today.map((s) => s.id)).toEqual(['fri-early', 'fri-mid', 'fri-late']);
  });
});
