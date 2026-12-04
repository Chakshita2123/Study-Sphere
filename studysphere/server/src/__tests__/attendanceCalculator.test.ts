import { describe, expect, it } from 'vitest';
import { calculateAttendanceMetrics } from '../utils/attendanceCalculator';

describe('calculateAttendanceMetrics', () => {
  it('handles zero classes held without flagging below target', () => {
    const result = calculateAttendanceMetrics({
      attended: 0,
      totalHeld: 0,
      targetPercentage: 75,
    });
    expect(result).toEqual({
      attended: 0,
      totalHeld: 0,
      targetPercentage: 75,
      percentage: 0,
      classesCanMiss: 0,
      classesMustAttend: 0,
      isBelowTarget: false,
    });
  });

  it('computes classesCanMiss accurately when above target', () => {
    // 16 / 20 = 80%; missing 1 -> 16/21 = 76.19% (>=75); missing 2 -> 16/22 = 72.73% (<75)
    const result = calculateAttendanceMetrics({
      attended: 16,
      totalHeld: 20,
      targetPercentage: 75,
    });
    expect(result.percentage).toBe(80);
    expect(result.isBelowTarget).toBe(false);
    expect(result.classesCanMiss).toBe(1);
    expect(result.classesMustAttend).toBe(0);
  });

  it('computes 0 classesCanMiss when exactly at target', () => {
    const result = calculateAttendanceMetrics({
      attended: 15,
      totalHeld: 20,
      targetPercentage: 75,
    });
    expect(result.percentage).toBe(75);
    expect(result.isBelowTarget).toBe(false);
    expect(result.classesCanMiss).toBe(0);
    expect(result.classesMustAttend).toBe(0);
  });

  it('computes classesMustAttend accurately when below target', () => {
    // 5 / 10 = 50%; need +10 -> 15/20 = 75%
    const result = calculateAttendanceMetrics({
      attended: 5,
      totalHeld: 10,
      targetPercentage: 75,
    });
    expect(result.percentage).toBe(50);
    expect(result.isBelowTarget).toBe(true);
    expect(result.classesCanMiss).toBe(0);
    expect(result.classesMustAttend).toBe(10);
  });

  it('rounds up non-integer classesMustAttend with custom target', () => {
    // 1 / 2 = 50%, target = 70% -> +1 gives 2/3 (66.7%), +2 gives 3/4 (75%)
    const result = calculateAttendanceMetrics({
      attended: 1,
      totalHeld: 2,
      targetPercentage: 70,
    });
    expect(result.isBelowTarget).toBe(true);
    expect(result.classesMustAttend).toBe(2);
  });

  it('guards against 100% target after an absence', () => {
    const result = calculateAttendanceMetrics({
      attended: 4,
      totalHeld: 5,
      targetPercentage: 100,
    });
    expect(result.isBelowTarget).toBe(true);
    expect(result.classesMustAttend).toBe(-1);
  });

  it('allows 0 missed classes when target is 100% and attendance is 100%', () => {
    const result = calculateAttendanceMetrics({
      attended: 5,
      totalHeld: 5,
      targetPercentage: 100,
    });
    expect(result.percentage).toBe(100);
    expect(result.isBelowTarget).toBe(false);
    expect(result.classesCanMiss).toBe(0);
    expect(result.classesMustAttend).toBe(0);
  });

  it('computes larger safe-bunk margin and two-decimal percentage rounding', () => {
    // 18 / 20 = 90%; missing 4 -> 18/24 = 75%; missing 5 -> 18/25 = 72%
    const highMargin = calculateAttendanceMetrics({
      attended: 18,
      totalHeld: 20,
      targetPercentage: 75,
    });
    expect(highMargin.classesCanMiss).toBe(4);
    expect(highMargin.isBelowTarget).toBe(false);

    // 2 / 3 = 66.67%
    const rounded = calculateAttendanceMetrics({
      attended: 2,
      totalHeld: 3,
      targetPercentage: 75,
    });
    expect(rounded.percentage).toBe(66.67);
    expect(rounded.classesMustAttend).toBe(1);
  });

  it('clamps out-of-range inputs safely', () => {
    const result = calculateAttendanceMetrics({
      attended: -3,
      totalHeld: -1,
      targetPercentage: 150,
    });
    expect(result).toEqual({
      attended: 0,
      totalHeld: 0,
      targetPercentage: 100,
      percentage: 0,
      classesCanMiss: 0,
      classesMustAttend: 0,
      isBelowTarget: false,
    });
  });
});
