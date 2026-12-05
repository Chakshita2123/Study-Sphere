import type {
  ScoreBreakdownDto,
  StudyBlockStatus,
  StudyBlockType,
  StudyMood,
  TaskRefType,
} from '@shared/types/domain';
import type { RankedStudyTask } from './plannerScoring.service';

export interface PackedStudyBlock {
  blockId: string;
  type: StudyBlockType;
  taskRef?: TaskRefType;
  title: string;
  subjectId?: string;
  subjectCode?: string;
  subjectName?: string;
  assignmentId?: string;
  examId?: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  score: number;
  scoreBreakdown?: ScoreBreakdownDto;
  reason: string;
  status: StudyBlockStatus;
}

export interface UnscheduledStudyTask {
  title: string;
  subjectId?: string;
  taskRef?: TaskRefType;
  assignmentId?: string;
  examId?: string;
  remainingMinutes: number;
  score: number;
  reason: string;
}

export interface FreeWindow {
  startMinutes: number;
  endMinutes: number;
}

export interface TimetableClassInterval {
  startTime: string;
  endTime: string;
}

const MIN_STUDY_BLOCK_MINUTES = 25;
const SHORT_BREAK_MINUTES = 10;
const BREAK_THRESHOLD_MINUTES = 60;
const DEFAULT_END_OF_DAY_MINUTES = 23 * 60;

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

export function recalculateBlockTimestamps(
  blocks: PackedStudyBlock[],
  startMinutes: number,
): PackedStudyBlock[] {
  let cursor = startMinutes;
  return blocks.map((block) => {
    const startTime = formatMinutesToHHmm(cursor);
    const endTime = formatMinutesToHHmm(cursor + block.durationMinutes);
    cursor += block.durationMinutes;
    return {
      ...block,
      startTime,
      endTime,
    };
  });
}

/**
 * Computes free time windows between `startMinutes` and `endOfDayMinutes`,
 * excluding today's scheduled class slots.
 */
export function computeFreeWindows(params: {
  startMinutes: number;
  endOfDayMinutes?: number;
  classSlots?: TimetableClassInterval[];
}): FreeWindow[] {
  const start = Math.max(0, params.startMinutes);
  const end = Math.min(1440, params.endOfDayMinutes ?? DEFAULT_END_OF_DAY_MINUTES);
  if (start >= end) return [];

  const intervals = (params.classSlots ?? [])
    .map((slot) => ({
      start: Math.max(start, parseHHmmToMinutes(slot.startTime)),
      end: Math.min(end, parseHHmmToMinutes(slot.endTime)),
    }))
    .filter((iv) => iv.end > iv.start)
    .sort((a, b) => a.start - b.start || a.end - b.end);

  // Merge overlapping/adjacent class intervals
  const merged: Array<{ start: number; end: number }> = [];
  for (const iv of intervals) {
    const prev = merged[merged.length - 1];
    if (!prev || iv.start > prev.end) {
      merged.push({ ...iv });
    } else {
      prev.end = Math.max(prev.end, iv.end);
    }
  }

  const free: FreeWindow[] = [];
  let cursor = start;
  for (const busy of merged) {
    if (busy.start > cursor) {
      free.push({ startMinutes: cursor, endMinutes: busy.start });
    }
    cursor = Math.max(cursor, busy.end);
  }
  if (cursor < end) {
    free.push({ startMinutes: cursor, endMinutes: end });
  }

  return free.filter((w) => w.endMinutes - w.startMinutes >= MIN_STUDY_BLOCK_MINUTES);
}

function getMoodMaxBlockMinutes(mood: StudyMood): number {
  if (mood === 'tired') return 45;
  if (mood === 'energetic') return 90;
  return 60;
}

function orderTasksForMood(tasks: RankedStudyTask[], mood: StudyMood): RankedStudyTask[] {
  if (mood === 'tired') {
    return [...tasks].sort((a, b) => {
      const aAdjusted = a.score - a.difficulty * 3;
      const bAdjusted = b.score - b.difficulty * 3;
      return bAdjusted - aAdjusted || a.difficulty - b.difficulty || a.estimatedMinutes - b.estimatedMinutes;
    });
  }
  if (mood === 'energetic') {
    return [...tasks].sort((a, b) => {
      const aAdjusted = a.score + a.difficulty * 3;
      const bAdjusted = b.score + b.difficulty * 3;
      return bAdjusted - aAdjusted || b.difficulty - a.difficulty || b.score - a.score;
    });
  }
  return [...tasks].sort((a, b) => b.score - a.score || a.estimatedMinutes - b.estimatedMinutes);
}

export interface SchedulePlanResult {
  blocks: PackedStudyBlock[];
  unscheduled: UnscheduledStudyTask[];
  freeWindows: FreeWindow[];
}

export function packTasksIntoBlocks(params: {
  rankedTasks: RankedStudyTask[];
  availableHours: number;
  startMinutes: number;
  endOfDayMinutes?: number;
  classSlots?: TimetableClassInterval[];
  mood?: StudyMood;
  blockIdPrefix?: string;
}): SchedulePlanResult {
  const {
    rankedTasks,
    availableHours,
    startMinutes,
    endOfDayMinutes = DEFAULT_END_OF_DAY_MINUTES,
    classSlots = [],
    mood = 'normal',
    blockIdPrefix = 'blk',
  } = params;

  const freeWindows = computeFreeWindows({
    startMinutes,
    endOfDayMinutes,
    classSlots,
  });

  if (rankedTasks.length === 0) {
    return { blocks: [], unscheduled: [], freeWindows };
  }

  const maxBlockMinutes = getMoodMaxBlockMinutes(mood);
  const orderedTasks = orderTasksForMood(rankedTasks, mood);
  const totalBudgetMinutes = Math.max(MIN_STUDY_BLOCK_MINUTES, Math.round(availableHours * 60));

  const queue = orderedTasks.map((task) => ({
    ...task,
    remainingMinutes: Math.max(MIN_STUDY_BLOCK_MINUTES, task.estimatedMinutes),
    partIndex: 1,
  }));

  const blocks: PackedStudyBlock[] = [];
  const leftoverTasks: typeof queue = [];
  let remainingBudget = totalBudgetMinutes;
  let seq = 1;
  let windowIdx = 0;
  let windowCursor = freeWindows[0]?.startMinutes ?? 0;
  let continuousWorkMinutes = 0;

  while (
    windowIdx < freeWindows.length &&
    remainingBudget >= MIN_STUDY_BLOCK_MINUTES &&
    queue.length > 0
  ) {
    const activeWindow = freeWindows[windowIdx]!;
    const windowRemaining = activeWindow.endMinutes - windowCursor;

    if (windowRemaining < MIN_STUDY_BLOCK_MINUTES) {
      windowIdx += 1;
      windowCursor = freeWindows[windowIdx]?.startMinutes ?? 0;
      continuousWorkMinutes = 0;
      continue;
    }

    const task = queue.shift()!;
    let desired = Math.min(maxBlockMinutes, Math.max(MIN_STUDY_BLOCK_MINUTES, task.remainingMinutes));
    if (
      task.remainingMinutes > maxBlockMinutes &&
      task.remainingMinutes - desired > 0 &&
      task.remainingMinutes - desired < MIN_STUDY_BLOCK_MINUTES
    ) {
      const balanced = task.remainingMinutes - MIN_STUDY_BLOCK_MINUTES;
      if (balanced >= MIN_STUDY_BLOCK_MINUTES) {
        desired = balanced;
      }
    }
    const duration = Math.min(desired, remainingBudget, windowRemaining);

    if (duration < MIN_STUDY_BLOCK_MINUTES) {
      // Cannot fit in this window; restore task and move to next window
      queue.unshift(task);
      windowIdx += 1;
      windowCursor = freeWindows[windowIdx]?.startMinutes ?? 0;
      continuousWorkMinutes = 0;
      continue;
    }

    const needsPartSuffix = task.estimatedMinutes > maxBlockMinutes || task.partIndex > 1;
    const partSuffix = needsPartSuffix ? ` (Part ${task.partIndex})` : '';

    blocks.push({
      blockId: `${blockIdPrefix}_${seq++}`,
      type: 'study',
      taskRef: task.taskRef,
      title: `${task.title}${partSuffix}`,
      subjectId: task.subjectId,
      subjectCode: task.subjectCode,
      subjectName: task.subjectName,
      ...(task.assignmentId ? { assignmentId: task.assignmentId } : {}),
      ...(task.examId ? { examId: task.examId } : {}),
      startTime: formatMinutesToHHmm(windowCursor),
      endTime: formatMinutesToHHmm(windowCursor + duration),
      durationMinutes: duration,
      score: task.score,
      scoreBreakdown: task.scoreBreakdown,
      reason: task.reason,
      status: 'pending',
    });

    windowCursor += duration;
    remainingBudget -= duration;
    continuousWorkMinutes += duration;
    task.remainingMinutes -= duration;
    task.partIndex += 1;

    if (task.remainingMinutes >= MIN_STUDY_BLOCK_MINUTES) {
      const insertAt = Math.min(1, queue.length);
      queue.splice(insertAt, 0, task);
    } else if (task.remainingMinutes > 0) {
      leftoverTasks.push(task);
    }

    const spaceAfterBlock = activeWindow.endMinutes - windowCursor;
    if (
      continuousWorkMinutes >= BREAK_THRESHOLD_MINUTES &&
      queue.length > 0 &&
      spaceAfterBlock >= SHORT_BREAK_MINUTES + MIN_STUDY_BLOCK_MINUTES &&
      remainingBudget >= SHORT_BREAK_MINUTES + MIN_STUDY_BLOCK_MINUTES
    ) {
      blocks.push({
        blockId: `${blockIdPrefix}_${seq++}`,
        type: 'break',
        title: 'Short Recharge Break',
        startTime: formatMinutesToHHmm(windowCursor),
        endTime: formatMinutesToHHmm(windowCursor + SHORT_BREAK_MINUTES),
        durationMinutes: SHORT_BREAK_MINUTES,
        score: 0,
        reason: '10-minute recharge break after 60+ minutes of focused work.',
        status: 'pending',
      });
      windowCursor += SHORT_BREAK_MINUTES;
      remainingBudget -= SHORT_BREAK_MINUTES;
      continuousWorkMinutes = 0;
    }
  }

  const unscheduledReason =
    freeWindows.length === 0
      ? 'No free time window remaining before end of day after scheduled classes.'
      : remainingBudget < MIN_STUDY_BLOCK_MINUTES
        ? `Exceeds today's ${availableHours}h available study budget.`
        : 'Could not fit into remaining free windows before end of day.';

  const unscheduled: UnscheduledStudyTask[] = [...leftoverTasks, ...queue].map((item) => ({
    title: item.title,
    subjectId: item.subjectId,
    taskRef: item.taskRef,
    ...(item.assignmentId ? { assignmentId: item.assignmentId } : {}),
    ...(item.examId ? { examId: item.examId } : {}),
    remainingMinutes: item.remainingMinutes,
    score: item.score,
    reason:
      item.remainingMinutes < MIN_STUDY_BLOCK_MINUTES
        ? `Remaining ${item.remainingMinutes} min is below the 25-min minimum block size.`
        : unscheduledReason,
  }));

  return { blocks, unscheduled, freeWindows };
}

/**
 * Re-packs an ordered list of blocks into `freeWindows` while respecting class gaps,
 * past-time boundary (`startMinutes`), and `availableHours` study budget.
 * Returns null if any study block cannot fit within the constraints.
 */
export function repackBlocksIntoWindows(params: {
  blocks: PackedStudyBlock[];
  freeWindows: FreeWindow[];
  availableHours: number;
}): PackedStudyBlock[] | null {
  const { blocks, freeWindows, availableHours } = params;
  const maxStudyMinutes = Math.max(MIN_STUDY_BLOCK_MINUTES, Math.round(availableHours * 60));

  const studyBlocks = blocks.filter((b) => b.type === 'study');
  const totalStudyMinutes = studyBlocks.reduce((sum, b) => sum + b.durationMinutes, 0);
  if (totalStudyMinutes > maxStudyMinutes) {
    return null;
  }

  if (studyBlocks.length === 0) {
    return [];
  }

  const result: PackedStudyBlock[] = [];
  let windowIdx = 0;
  let cursor = freeWindows[0]?.startMinutes ?? 0;
  let continuousWork = 0;
  let breakSeq = 1;

  for (let i = 0; i < studyBlocks.length; i += 1) {
    const block = studyBlocks[i]!;
    while (
      windowIdx < freeWindows.length &&
      freeWindows[windowIdx]!.endMinutes - cursor < block.durationMinutes
    ) {
      windowIdx += 1;
      cursor = freeWindows[windowIdx]?.startMinutes ?? 0;
      continuousWork = 0;
    }

    if (windowIdx >= freeWindows.length) {
      return null;
    }

    const startTime = formatMinutesToHHmm(cursor);
    const endTime = formatMinutesToHHmm(cursor + block.durationMinutes);
    result.push({
      ...block,
      startTime,
      endTime,
    });

    cursor += block.durationMinutes;
    continuousWork += block.durationMinutes;

    const nextBlock = studyBlocks[i + 1];
    const remainingInWindow = freeWindows[windowIdx]!.endMinutes - cursor;
    if (
      nextBlock &&
      continuousWork >= BREAK_THRESHOLD_MINUTES &&
      remainingInWindow >= SHORT_BREAK_MINUTES + nextBlock.durationMinutes
    ) {
      result.push({
        blockId: `brk_${Date.now().toString(36)}_${breakSeq++}`,
        type: 'break',
        title: 'Short Recharge Break',
        startTime: formatMinutesToHHmm(cursor),
        endTime: formatMinutesToHHmm(cursor + SHORT_BREAK_MINUTES),
        durationMinutes: SHORT_BREAK_MINUTES,
        score: 0,
        reason: '10-minute recharge break after 60+ minutes of focused work.',
        status: 'pending',
      });
      cursor += SHORT_BREAK_MINUTES;
      continuousWork = 0;
    }
  }

  return result;
}
