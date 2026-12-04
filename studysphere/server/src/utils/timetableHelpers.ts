import { getDayOfWeekInTimezone } from './timezone';

export interface TimeIntervalLike {
  id?: string;
  _id?: { toString(): string };
  startTime: string;
  endTime: string;
}

export interface WeekdaySlotLike {
  dayOfWeek: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  startTime: string;
}

export function parseTimeToMinutes(hhmm: string): number {
  const [hoursStr = '0', minsStr = '0'] = hhmm.split(':');
  return Number(hoursStr) * 60 + Number(minsStr);
}

/**
 * Half-open interval overlap check: back-to-back classes (e.g. 09:00-10:00 and 10:00-11:00)
 * do NOT overlap.
 */
export function slotsOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string,
): boolean {
  const aStartMin = parseTimeToMinutes(aStart);
  const aEndMin = parseTimeToMinutes(aEnd);
  const bStartMin = parseTimeToMinutes(bStart);
  const bEndMin = parseTimeToMinutes(bEnd);

  return aStartMin < bEndMin && bStartMin < aEndMin;
}

export function findOverlappingSlot<T extends TimeIntervalLike>(
  existingSlots: T[],
  candidateStart: string,
  candidateEnd: string,
  excludeId?: string,
): T | null {
  for (const slot of existingSlots) {
    const slotId = slot.id ?? slot._id?.toString();
    if (excludeId && slotId === excludeId) continue;
    if (slotsOverlap(candidateStart, candidateEnd, slot.startTime, slot.endTime)) {
      return slot;
    }
  }
  return null;
}

/**
 * Returns classes occurring on today's weekday in `timeZone` (defaulting to Asia/Kolkata),
 * sorted chronologically by `startTime`.
 */
export function selectTodaysClasses<T extends WeekdaySlotLike>(
  slots: T[],
  now: Date = new Date(),
  timeZone: string = 'Asia/Kolkata',
): T[] {
  const todayDow = getDayOfWeekInTimezone(now, timeZone);
  return slots
    .filter((slot) => slot.dayOfWeek === todayDow)
    .sort((a, b) => parseTimeToMinutes(a.startTime) - parseTimeToMinutes(b.startTime));
}
