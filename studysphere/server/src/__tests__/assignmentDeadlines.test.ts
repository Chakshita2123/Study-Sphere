import { describe, expect, it } from 'vitest';
import { classifyAssignmentDeadline } from '../utils/assignmentDeadlines';

describe('classifyAssignmentDeadline (Asia/Kolkata UTC boundary behavior)', () => {
  const IST = 'Asia/Kolkata';

  it('marks incomplete past deadlines as overdue across IST midnight', () => {
    // 2026-12-03 23:59:00 IST == 2026-12-03T18:29:00.000Z
    const dueDate = new Date('2026-12-03T18:29:00.000Z');
    // 2026-12-04 00:10:00 IST == 2026-12-03T18:40:00.000Z (still Dec 3 in UTC, Dec 4 in IST)
    const now = new Date('2026-12-03T18:40:00.000Z');

    const result = classifyAssignmentDeadline(dueDate, 'todo', now, IST);
    expect(result).toEqual({
      deadlineStatus: 'overdue',
      isOverdue: true,
      daysUntilDue: -1,
    });
  });

  it('marks an earlier-today missed deadline as overdue', () => {
    // 2026-12-04 09:00:00 IST == 2026-12-04T03:30:00.000Z
    const dueDate = new Date('2026-12-04T03:30:00.000Z');
    // 2026-12-04 15:00:00 IST == 2026-12-04T09:30:00.000Z
    const now = new Date('2026-12-04T09:30:00.000Z');

    const result = classifyAssignmentDeadline(dueDate, 'in_progress', now, IST);
    expect(result).toEqual({
      deadlineStatus: 'overdue',
      isOverdue: true,
      daysUntilDue: 0,
    });
  });

  it('marks same-day IST future deadlines as due_today even when UTC dates differ', () => {
    // 2026-12-04 23:59:00 IST == 2026-12-04T18:29:00.000Z
    const dueDate = new Date('2026-12-04T18:29:00.000Z');
    // 2026-12-04 01:00:00 IST == 2026-12-03T19:30:00.000Z (Dec 3 in UTC, Dec 4 in IST)
    const now = new Date('2026-12-03T19:30:00.000Z');

    const result = classifyAssignmentDeadline(dueDate, 'todo', now, IST);
    expect(result).toEqual({
      deadlineStatus: 'due_today',
      isOverdue: false,
      daysUntilDue: 0,
    });
  });

  it('marks tomorrow IST (even if same UTC calendar day) and up to 7 days as due_this_week', () => {
    // Now: 2026-12-04 22:00:00 IST == 2026-12-04T16:30:00.000Z
    const now = new Date('2026-12-04T16:30:00.000Z');
    // Tomorrow early morning: 2026-12-05 01:00:00 IST == 2026-12-04T19:30:00.000Z (both Dec 4 in UTC)
    const tomorrowIst = new Date('2026-12-04T19:30:00.000Z');
    // Day 7: 2026-12-11 23:59:00 IST == 2026-12-11T18:29:00.000Z
    const sevenDaysIst = new Date('2026-12-11T18:29:00.000Z');

    expect(classifyAssignmentDeadline(tomorrowIst, 'todo', now, IST)).toEqual({
      deadlineStatus: 'due_this_week',
      isOverdue: false,
      daysUntilDue: 1,
    });

    expect(classifyAssignmentDeadline(sevenDaysIst, 'in_progress', now, IST)).toEqual({
      deadlineStatus: 'due_this_week',
      isOverdue: false,
      daysUntilDue: 7,
    });
  });

  it('marks deadlines beyond 7 calendar days as upcoming', () => {
    const now = new Date('2026-12-04T09:30:00.000Z'); // 15:00 IST
    const day8 = new Date('2026-12-12T18:29:00.000Z'); // 2026-12-12 23:59 IST

    expect(classifyAssignmentDeadline(day8, 'todo', now, IST)).toEqual({
      deadlineStatus: 'upcoming',
      isOverdue: false,
      daysUntilDue: 8,
    });
  });

  it('never flags completed assignments as overdue', () => {
    const now = new Date('2026-12-04T09:30:00.000Z');
    const pastDue = new Date('2026-12-01T18:29:00.000Z');

    expect(classifyAssignmentDeadline(pastDue, 'completed', now, IST)).toEqual({
      deadlineStatus: 'completed',
      isOverdue: false,
      daysUntilDue: -3,
    });
  });
});
