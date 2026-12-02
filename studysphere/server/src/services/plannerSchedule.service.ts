import type { StudyBlockStatus, StudyBlockType } from '@shared/types/domain';
import type { RankedStudyTask } from './plannerScoring.service';

export interface PackedStudyBlock {
  blockId: string;
  type: StudyBlockType;
  title: string;
  subjectId?: string;
  assignmentId?: string;
  examId?: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  score: number;
  reason: string;
  status: StudyBlockStatus;
}

const MAX_STUDY_BLOCK_MINUTES = 60;
const MIN_STUDY_BLOCK_MINUTES = 25;
const SHORT_BREAK_MINUTES = 10;

export function formatMinutesToHHmm(totalMinutes: number): string {
  const normalized = ((Math.round(totalMinutes) % 1440) + 1440) % 1440;
  const hh = String(Math.floor(normalized / 60)).padStart(2, '0');
  const mm = String(normalized % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function parseHHmmToMinutes(hhmm: string): number {
  const [h = 9, m = 0] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function roundUpTo15Minutes(minutes: number): number {
  return Math.ceil(minutes / 15) * 15;
}

export function packTasksIntoBlocks(params: {
  rankedTasks: RankedStudyTask[];
  availableHours: number;
  startMinutes: number;
  blockIdPrefix?: string;
}): PackedStudyBlock[] {
  const { rankedTasks, availableHours, startMinutes, blockIdPrefix = 'blk' } = params;

  const totalBudget = Math.max(30, Math.round(availableHours * 60));
  if (rankedTasks.length === 0) {
    return [];
  }

  // Build slice queue (split tasks > 60m into up to 2-3 parts so diverse subjects fit)
  const queue: Array<RankedStudyTask & { remainingMinutes: number; partIndex: number }> =
    rankedTasks.map((task) => ({
      ...task,
      remainingMinutes: task.estimatedMinutes,
      partIndex: 1,
    }));

  const blocks: PackedStudyBlock[] = [];
  let remainingBudget = totalBudget;
  let cursorMinutes = startMinutes;
  let seq = 1;
  let safetyCounter = 0;

  while (remainingBudget >= MIN_STUDY_BLOCK_MINUTES && queue.length > 0 && safetyCounter < 40) {
    safetyCounter += 1;
    const task = queue.shift()!;
    if (task.remainingMinutes < MIN_STUDY_BLOCK_MINUTES && task.remainingMinutes <= remainingBudget) {
      // Allow short tail if >= 20 min, else clamp up to MIN
    }

    const desiredDuration = Math.min(
      MAX_STUDY_BLOCK_MINUTES,
      Math.max(MIN_STUDY_BLOCK_MINUTES, task.remainingMinutes),
    );
    const duration = Math.min(desiredDuration, remainingBudget);

    if (duration < MIN_STUDY_BLOCK_MINUTES) {
      break;
    }

    const partSuffix =
      task.estimatedMinutes > MAX_STUDY_BLOCK_MINUTES ? ` (Part ${task.partIndex})` : '';

    blocks.push({
      blockId: `${blockIdPrefix}_${seq++}`,
      type: 'study',
      title: `${task.title}${partSuffix}`,
      subjectId: task.subjectId,
      ...(task.assignmentId ? { assignmentId: task.assignmentId } : {}),
      ...(task.examId ? { examId: task.examId } : {}),
      startTime: formatMinutesToHHmm(cursorMinutes),
      endTime: formatMinutesToHHmm(cursorMinutes + duration),
      durationMinutes: duration,
      score: task.score,
      reason: task.reason,
      status: 'pending',
    });

    cursorMinutes += duration;
    remainingBudget -= duration;
    task.remainingMinutes -= duration;
    task.partIndex += 1;

    // Re-queue remaining task portion after next top item for variety
    if (task.remainingMinutes >= MIN_STUDY_BLOCK_MINUTES) {
      const insertAt = Math.min(1, queue.length);
      queue.splice(insertAt, 0, task);
    }

    // Add a short break if enough budget remains for both break + another study block
    if (
      queue.length > 0 &&
      remainingBudget >= SHORT_BREAK_MINUTES + MIN_STUDY_BLOCK_MINUTES
    ) {
      blocks.push({
        blockId: `${blockIdPrefix}_${seq++}`,
        type: 'break',
        title: 'Short Recharge Break',
        startTime: formatMinutesToHHmm(cursorMinutes),
        endTime: formatMinutesToHHmm(cursorMinutes + SHORT_BREAK_MINUTES),
        durationMinutes: SHORT_BREAK_MINUTES,
        score: 0,
        reason: 'Short recovery break to maintain focus between deep-work sessions.',
        status: 'pending',
      });
      cursorMinutes += SHORT_BREAK_MINUTES;
      remainingBudget -= SHORT_BREAK_MINUTES;
    }
  }

  return blocks;
}

/**
 * Recomputes contiguous startTime / endTime values after block reordering while keeping exact durations.
 */
export function recalculateBlockTimestamps(
  blocks: PackedStudyBlock[],
  startMinutes: number,
): PackedStudyBlock[] {
  let cursor = startMinutes;
  return blocks.map((block) => {
    const startTime = formatMinutesToHHmm(cursor);
    cursor += block.durationMinutes;
    const endTime = formatMinutesToHHmm(cursor);
    return {
      ...block,
      startTime,
      endTime,
    };
  });
}
