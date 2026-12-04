import type { AssignmentStatus, DeadlineStatus } from '@shared/types/domain';
import { diffCalendarDaysInTimezone } from './timezone';

export interface DeadlineClassification {
  deadlineStatus: DeadlineStatus;
  isOverdue: boolean;
  daysUntilDue: number;
}

/**
 * Classifies an assignment deadline stored in UTC relative to `now` in an IANA timezone
 * (defaulting to Asia/Kolkata).
 * - overdue: incomplete and either calendar day < today in timeZone or dueDate < now
 * - due_today: incomplete, not yet past dueDate, and due on today's calendar date in timeZone
 * - due_this_week: incomplete and due 1..7 calendar days from today in timeZone
 * - upcoming: incomplete and due > 7 calendar days from today in timeZone
 */
export function classifyAssignmentDeadline(
  dueDate: Date,
  status: AssignmentStatus,
  now: Date = new Date(),
  timeZone: string = 'Asia/Kolkata',
): DeadlineClassification {
  const daysUntilDue = diffCalendarDaysInTimezone(now, dueDate, timeZone);

  if (status === 'completed') {
    return {
      deadlineStatus: 'completed',
      isOverdue: false,
      daysUntilDue,
    };
  }

  if (daysUntilDue < 0 || dueDate.getTime() < now.getTime()) {
    return {
      deadlineStatus: 'overdue',
      isOverdue: true,
      daysUntilDue,
    };
  }

  if (daysUntilDue === 0) {
    return {
      deadlineStatus: 'due_today',
      isOverdue: false,
      daysUntilDue,
    };
  }

  if (daysUntilDue <= 7) {
    return {
      deadlineStatus: 'due_this_week',
      isOverdue: false,
      daysUntilDue,
    };
  }

  return {
    deadlineStatus: 'upcoming',
    isOverdue: false,
    daysUntilDue,
  };
}
