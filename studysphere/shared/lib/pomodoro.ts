export type PomodoroPhase = 'focus' | 'short_break' | 'long_break';
export type PomodoroStatus = 'idle' | 'running' | 'paused';

export interface PomodoroDurations {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
}

export const DEFAULT_POMODORO_DURATIONS: PomodoroDurations = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
};

export const MIN_DURATION_MINUTES = 1;
export const MAX_DURATION_MINUTES = 120;
export const MIN_LOG_MINUTES = 5;
export const FOCUS_ROUNDS_PER_CYCLE = 4;

export function clampDurationMinutes(value: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(MAX_DURATION_MINUTES, Math.max(MIN_DURATION_MINUTES, Math.round(value)));
}

export function getPhaseDurationMs(phase: PomodoroPhase, durations: PomodoroDurations): number {
  const minutes =
    phase === 'focus'
      ? durations.focusMinutes
      : phase === 'short_break'
        ? durations.shortBreakMinutes
        : durations.longBreakMinutes;
  return clampDurationMinutes(minutes, 25) * 60_000;
}

export function getPhaseLabel(phase: PomodoroPhase): string {
  switch (phase) {
    case 'focus':
      return 'Focus';
    case 'short_break':
      return 'Short Break';
    case 'long_break':
      return 'Long Break';
  }
}

/**
 * Computes remaining milliseconds from timestamp (`targetEndMs - nowMs`) when running,
 * rather than counting interval ticks, so background tabs and sleep stay accurate.
 */
export function computeRemainingMs(params: {
  status: PomodoroStatus;
  targetEndMs: number | null;
  remainingMs: number;
  nowMs?: number;
}): number {
  const { status, targetEndMs, remainingMs, nowMs = Date.now() } = params;
  if (status === 'running' && targetEndMs !== null) {
    return Math.max(0, targetEndMs - nowMs);
  }
  return Math.max(0, remainingMs);
}

/**
 * Transitions from Focus -> Short Break (rounds 1-3) or Long Break (every 4th round),
 * and from any break back to Focus.
 */
export function getNextPhaseTransition(
  currentPhase: PomodoroPhase,
  completedFocusRoundsInCycle: number,
): {
  nextPhase: PomodoroPhase;
  nextRoundsInCycle: number;
  focusCompleted: boolean;
} {
  if (currentPhase === 'focus') {
    const nextCount = completedFocusRoundsInCycle + 1;
    if (nextCount >= FOCUS_ROUNDS_PER_CYCLE) {
      return {
        nextPhase: 'long_break',
        nextRoundsInCycle: 0,
        focusCompleted: true,
      };
    }
    return {
      nextPhase: 'short_break',
      nextRoundsInCycle: nextCount,
      focusCompleted: true,
    };
  }

  return {
    nextPhase: 'focus',
    nextRoundsInCycle: completedFocusRoundsInCycle,
    focusCompleted: false,
  };
}

/**
 * Determines whether a focus round should be logged as a StudySession and
 * how many whole minutes should be recorded.
 * - Completed focus rounds log full configured minutes if >= minimumMinutes.
 * - Early-skipped focus rounds log elapsed minutes only if >= minimumMinutes.
 * - Break phases and rounds under minimumMinutes are never logged.
 */
export function evaluateFocusRoundLogging(params: {
  phase: PomodoroPhase;
  totalDurationMs: number;
  remainingMs: number;
  skipped: boolean;
  minimumMinutes?: number;
}): {
  shouldLog: boolean;
  durationMinutes: number;
} {
  const {
    phase,
    totalDurationMs,
    remainingMs,
    skipped,
    minimumMinutes = MIN_LOG_MINUTES,
  } = params;

  if (phase !== 'focus') {
    return { shouldLog: false, durationMinutes: 0 };
  }

  if (!skipped) {
    const completedMinutes = Math.round(totalDurationMs / 60_000);
    return {
      shouldLog: completedMinutes >= minimumMinutes,
      durationMinutes: completedMinutes >= minimumMinutes ? completedMinutes : 0,
    };
  }

  const elapsedMs = Math.max(0, totalDurationMs - Math.max(0, remainingMs));
  const elapsedMinutes = Math.floor(elapsedMs / 60_000);
  return {
    shouldLog: elapsedMinutes >= minimumMinutes,
    durationMinutes: elapsedMinutes >= minimumMinutes ? elapsedMinutes : 0,
  };
}

export function formatTimerClock(ms: number): string {
  const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
