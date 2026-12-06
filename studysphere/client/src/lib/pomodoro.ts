export {
  clampDurationMinutes,
  computeRemainingMs,
  DEFAULT_POMODORO_DURATIONS,
  evaluateFocusRoundLogging,
  FOCUS_ROUNDS_PER_CYCLE,
  formatTimerClock,
  getNextPhaseTransition,
  getPhaseDurationMs,
  getPhaseLabel,
  MAX_DURATION_MINUTES,
  MIN_DURATION_MINUTES,
  MIN_LOG_MINUTES,
  type PomodoroDurations,
  type PomodoroPhase,
  type PomodoroStatus,
} from '@shared/lib/pomodoro';

export function generateClientRoundId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `pomo_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function playSoftFocusChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [523.25, 659.25]; // Soft C5 -> E5 interval

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.16;

      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.1, start + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.42);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.45);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => undefined);
    }, 1000);
  } catch {
    // Ignore audio context errors when autoplay or Web Audio is unavailable
  }
}
