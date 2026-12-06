import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { dashboardKeys } from '../api/dashboard.api';
import { planKeys, updatePlanBlockStatusApi } from '../api/plans.api';
import { createSessionApi, sessionKeys } from '../api/sessions.api';
import { Button } from '../components/ui/button';
import { ConfirmDialog } from '../components/ui/confirm-dialog';
import { Dialog } from '../components/ui/dialog';
import { useToast } from '../components/ui/toast';
import {
  clampDurationMinutes,
  computeRemainingMs,
  DEFAULT_POMODORO_DURATIONS,
  evaluateFocusRoundLogging,
  formatTimerClock,
  generateClientRoundId,
  getNextPhaseTransition,
  getPhaseDurationMs,
  getPhaseLabel,
  MIN_LOG_MINUTES,
  playSoftFocusChime,
  type PomodoroDurations,
  type PomodoroPhase,
  type PomodoroStatus,
} from '../lib/pomodoro';
import { useAuth } from './AuthContext';

const DEFAULT_PAGE_TITLE = 'StudySphere — Student Academic Command Center';
const STORAGE_PREFIX = 'studysphere_pomodoro_v1_';

export interface PlanBlockLink {
  planId: string;
  blockId: string;
  blockTitle: string;
}

interface PersistedPomodoroState {
  phase: PomodoroPhase;
  status: PomodoroStatus;
  durations: PomodoroDurations;
  targetEndMs: number | null;
  remainingMs: number;
  totalDurationMs: number;
  startedAtIso: string | null;
  completedFocusRoundsInCycle: number;
  completedFocusRoundsToday: number;
  completedDateKey: string;
  currentRoundId: string | null;
  subjectId: string;
  note: string;
  planContext: PlanBlockLink | null;
  soundEnabled: boolean;
  notificationsEnabled: boolean;
  loggedRoundIds: string[];
}

interface PendingSkipPrompt {
  elapsedMinutes: number;
  roundId: string;
  subjectId: string;
  note: string;
  startedAtIso: string | null;
  planContext: PlanBlockLink | null;
}

interface PomodoroContextValue {
  phase: PomodoroPhase;
  status: PomodoroStatus;
  durations: PomodoroDurations;
  remainingMs: number;
  totalDurationMs: number;
  completedFocusRoundsInCycle: number;
  completedFocusRoundsToday: number;
  subjectId: string;
  note: string;
  planContext: PlanBlockLink | null;
  soundEnabled: boolean;
  notificationsEnabled: boolean;
  notificationPermission: NotificationPermission | 'unsupported';
  start: () => void;
  pause: () => void;
  resume: () => void;
  reset: () => void;
  skip: () => void;
  selectPhase: (phase: PomodoroPhase) => void;
  updateDurations: (next: Partial<PomodoroDurations>) => void;
  setSubjectId: (subjectId: string) => void;
  setNote: (note: string) => void;
  toggleSound: () => void;
  toggleNotifications: () => Promise<void>;
  startFocusFromPlanBlock: (params: {
    subjectId?: string;
    durationMinutes: number;
    note: string;
    planId: string;
    blockId: string;
    blockTitle: string;
  }) => void;
  startDevQuickRound?: () => void;
}

const PomodoroContext = createContext<PomodoroContextValue | undefined>(undefined);

function getTodayKey(timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

function createInitialState(timeZone: string): PersistedPomodoroState {
  const initialMs = getPhaseDurationMs('focus', DEFAULT_POMODORO_DURATIONS);
  return {
    phase: 'focus',
    status: 'idle',
    durations: DEFAULT_POMODORO_DURATIONS,
    targetEndMs: null,
    remainingMs: initialMs,
    totalDurationMs: initialMs,
    startedAtIso: null,
    completedFocusRoundsInCycle: 0,
    completedFocusRoundsToday: 0,
    completedDateKey: getTodayKey(timeZone),
    currentRoundId: null,
    subjectId: '',
    note: '',
    planContext: null,
    soundEnabled: true,
    notificationsEnabled: false,
    loggedRoundIds: [],
  };
}

function loadStoredState(storageKey: string, timeZone: string): PersistedPomodoroState {
  const fallback = createInitialState(timeZone);
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedPomodoroState>;
    const todayKey = getTodayKey(timeZone);

    const durations: PomodoroDurations = {
      focusMinutes: clampDurationMinutes(
        parsed.durations?.focusMinutes ?? DEFAULT_POMODORO_DURATIONS.focusMinutes,
        DEFAULT_POMODORO_DURATIONS.focusMinutes,
      ),
      shortBreakMinutes: clampDurationMinutes(
        parsed.durations?.shortBreakMinutes ?? DEFAULT_POMODORO_DURATIONS.shortBreakMinutes,
        DEFAULT_POMODORO_DURATIONS.shortBreakMinutes,
      ),
      longBreakMinutes: clampDurationMinutes(
        parsed.durations?.longBreakMinutes ?? DEFAULT_POMODORO_DURATIONS.longBreakMinutes,
        DEFAULT_POMODORO_DURATIONS.longBreakMinutes,
      ),
    };

    const phase: PomodoroPhase =
      parsed.phase === 'short_break' || parsed.phase === 'long_break' ? parsed.phase : 'focus';
    const status: PomodoroStatus =
      parsed.status === 'running' || parsed.status === 'paused' ? parsed.status : 'idle';
    const defaultMs = getPhaseDurationMs(phase, durations);

    return {
      phase,
      status,
      durations,
      targetEndMs: typeof parsed.targetEndMs === 'number' ? parsed.targetEndMs : null,
      remainingMs: typeof parsed.remainingMs === 'number' ? Math.max(0, parsed.remainingMs) : defaultMs,
      totalDurationMs:
        typeof parsed.totalDurationMs === 'number' && parsed.totalDurationMs > 0
          ? parsed.totalDurationMs
          : defaultMs,
      startedAtIso: typeof parsed.startedAtIso === 'string' ? parsed.startedAtIso : null,
      completedFocusRoundsInCycle:
        typeof parsed.completedFocusRoundsInCycle === 'number'
          ? Math.max(0, Math.min(3, parsed.completedFocusRoundsInCycle))
          : 0,
      completedFocusRoundsToday:
        parsed.completedDateKey === todayKey && typeof parsed.completedFocusRoundsToday === 'number'
          ? Math.max(0, parsed.completedFocusRoundsToday)
          : 0,
      completedDateKey: todayKey,
      currentRoundId: typeof parsed.currentRoundId === 'string' ? parsed.currentRoundId : null,
      subjectId: typeof parsed.subjectId === 'string' ? parsed.subjectId : '',
      note: typeof parsed.note === 'string' ? parsed.note : '',
      planContext:
        parsed.planContext &&
        typeof parsed.planContext.planId === 'string' &&
        typeof parsed.planContext.blockId === 'string'
          ? parsed.planContext
          : null,
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      notificationsEnabled:
        typeof parsed.notificationsEnabled === 'boolean' ? parsed.notificationsEnabled : false,
      loggedRoundIds: Array.isArray(parsed.loggedRoundIds)
        ? parsed.loggedRoundIds.filter((id): id is string => typeof id === 'string').slice(-50)
        : [],
    };
  } catch {
    return fallback;
  }
}

export function PomodoroProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const timeZone = user?.timezone || 'Asia/Kolkata';
  const storageKey = `${STORAGE_PREFIX}${user?.id ?? 'guest'}`;

  const [state, setState] = useState<PersistedPomodoroState>(() =>
    loadStoredState(storageKey, timeZone),
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [announcement, setAnnouncement] = useState<string>('');
  const [pendingSkipPrompt, setPendingSkipPrompt] = useState<PendingSkipPrompt | null>(null);
  const [pendingPlanConfirm, setPendingPlanConfirm] = useState<PlanBlockLink | null>(null);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(
    () => (typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'),
  );

  // Guard against double completion / double logging across rapid ticks or refreshes
  const handlingRoundRef = useRef<string | null>(null);
  const loggedRoundIdsRef = useRef<Set<string>>(new Set(state.loggedRoundIds));

  // Reload user-scoped state when active user changes
  useEffect(() => {
    const loaded = loadStoredState(storageKey, timeZone);
    loggedRoundIdsRef.current = new Set(loaded.loggedRoundIds);
    handlingRoundRef.current = null;
    setState(loaded);
    setNowMs(Date.now());
  }, [storageKey, timeZone]);

  // Persist to localStorage whenever state updates
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      // Ignore storage errors
    }
  }, [storageKey, state]);

  const markPlanBlockDoneMutation = useMutation({
    mutationFn: ({ planId, blockId }: { planId: string; blockId: string }) =>
      updatePlanBlockStatusApi(planId, blockId, 'done'),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: planKeys.today });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      toast({ variant: 'success', title: 'Plan block marked done' });
      setPendingPlanConfirm(null);
    },
    onError: () => {
      toast({ variant: 'error', title: 'Could not mark plan block done' });
    },
  });

  const logCompletedFocusSession = useCallback(
    async (params: {
      roundId: string;
      durationMinutes: number;
      subjectId: string;
      note: string;
      startedAtIso: string | null;
      planContext: PlanBlockLink | null;
    }) => {
      const { roundId, durationMinutes, subjectId, note, startedAtIso, planContext } = params;
      if (loggedRoundIdsRef.current.has(roundId)) {
        return;
      }
      loggedRoundIdsRef.current.add(roundId);
      setState((prev) => ({
        ...prev,
        loggedRoundIds: [...prev.loggedRoundIds.slice(-49), roundId],
      }));

      try {
        await createSessionApi({
          ...(subjectId ? { subjectId } : {}),
          durationMinutes,
          dateKey: getTodayKey(timeZone),
          startedAt: startedAtIso ?? undefined,
          source: 'pomodoro',
          clientRoundId: roundId,
          ...(planContext ? { planId: planContext.planId, planBlockId: planContext.blockId } : {}),
          note: note.trim() || undefined,
        });
        void queryClient.invalidateQueries({ queryKey: sessionKeys.all });
        void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
        void queryClient.invalidateQueries({ queryKey: planKeys.today });

        if (planContext) {
          setPendingPlanConfirm(planContext);
        }
      } catch {
        // Keep roundId in logged set only on success? Allow retry only if never recorded
        loggedRoundIdsRef.current.delete(roundId);
        toast({
          variant: 'error',
          title: 'Could not save focus session',
          description: 'Check your connection and log manually if needed.',
        });
      }
    },
    [queryClient, timeZone, toast],
  );

  const notifyPhaseFinished = useCallback(
    (finishedPhase: PomodoroPhase, nextPhase: PomodoroPhase, loggedMinutes: number) => {
      const finishedLabel = getPhaseLabel(finishedPhase);
      const nextLabel = getPhaseLabel(nextPhase);
      const body =
        finishedPhase === 'focus'
          ? loggedMinutes > 0
            ? `Logged ${loggedMinutes} minutes. Up next: ${nextLabel}.`
            : `Round complete. Up next: ${nextLabel}.`
          : `${finishedLabel} finished. Ready for ${nextLabel}.`;

      if (state.soundEnabled) {
        playSoftFocusChime();
      }

      if (
        state.notificationsEnabled &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted'
      ) {
        try {
          new Notification(`${finishedLabel} complete`, { body });
        } catch {
          // Ignore notification construction errors
        }
      }

      toast({
        variant: 'success',
        title: `${finishedLabel} complete`,
        description: body,
      });

      setAnnouncement(`${finishedLabel} complete. ${body}`);
    },
    [state.notificationsEnabled, state.soundEnabled, toast],
  );

  const completeNaturalRound = useCallback(
    (snapshot: PersistedPomodoroState) => {
      const guardKey = snapshot.currentRoundId ?? `${snapshot.phase}_${snapshot.targetEndMs}`;
      if (handlingRoundRef.current === guardKey) {
        return;
      }
      handlingRoundRef.current = guardKey;

      const { nextPhase, nextRoundsInCycle, focusCompleted } = getNextPhaseTransition(
        snapshot.phase,
        snapshot.completedFocusRoundsInCycle,
      );
      const nextDurationMs = getPhaseDurationMs(nextPhase, snapshot.durations);
      const todayKey = getTodayKey(timeZone);

      const loggingEval = evaluateFocusRoundLogging({
        phase: snapshot.phase,
        totalDurationMs: snapshot.totalDurationMs,
        remainingMs: 0,
        skipped: false,
      });

      if (loggingEval.shouldLog && snapshot.currentRoundId) {
        void logCompletedFocusSession({
          roundId: snapshot.currentRoundId,
          durationMinutes: loggingEval.durationMinutes,
          subjectId: snapshot.subjectId,
          note: snapshot.note,
          startedAtIso: snapshot.startedAtIso,
          planContext: snapshot.planContext,
        });
      }

      setState((prev) => ({
        ...prev,
        phase: nextPhase,
        status: 'idle',
        targetEndMs: null,
        remainingMs: nextDurationMs,
        totalDurationMs: nextDurationMs,
        startedAtIso: null,
        currentRoundId: null,
        planContext: null,
        completedFocusRoundsInCycle: nextRoundsInCycle,
        completedDateKey: todayKey,
        completedFocusRoundsToday: focusCompleted
          ? (prev.completedDateKey === todayKey ? prev.completedFocusRoundsToday : 0) + 1
          : prev.completedDateKey === todayKey
            ? prev.completedFocusRoundsToday
            : 0,
      }));

      notifyPhaseFinished(snapshot.phase, nextPhase, loggingEval.durationMinutes);
    },
    [logCompletedFocusSession, notifyPhaseFinished, timeZone],
  );

  // Ticker + visibility/focus sync based on timestamps
  useEffect(() => {
    if (state.status !== 'running') {
      return;
    }

    const syncClock = () => {
      const now = Date.now();
      setNowMs(now);
      const liveRemaining = computeRemainingMs({
        status: state.status,
        targetEndMs: state.targetEndMs,
        remainingMs: state.remainingMs,
        nowMs: now,
      });
      if (liveRemaining <= 0) {
        completeNaturalRound(state);
      }
    };

    syncClock();
    const interval = window.setInterval(syncClock, 250);
    window.addEventListener('visibilitychange', syncClock);
    window.addEventListener('focus', syncClock);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('visibilitychange', syncClock);
      window.removeEventListener('focus', syncClock);
    };
  }, [state, completeNaturalRound]);

  const liveRemainingMs = useMemo(
    () =>
      computeRemainingMs({
        status: state.status,
        targetEndMs: state.targetEndMs,
        remainingMs: state.remainingMs,
        nowMs,
      }),
    [state.status, state.targetEndMs, state.remainingMs, nowMs],
  );

  // Update browser tab title while round is active
  useEffect(() => {
    if (state.status === 'running') {
      document.title = `${formatTimerClock(liveRemainingMs)} · ${getPhaseLabel(state.phase)} — StudySphere`;
    } else if (state.status === 'paused') {
      document.title = `⏸ ${formatTimerClock(liveRemainingMs)} · ${getPhaseLabel(state.phase)} — StudySphere`;
    } else {
      document.title = DEFAULT_PAGE_TITLE;
    }
    return () => {
      document.title = DEFAULT_PAGE_TITLE;
    };
  }, [state.status, state.phase, liveRemainingMs]);

  const start = useCallback(() => {
    const now = Date.now();
    const durationMs = getPhaseDurationMs(state.phase, state.durations);
    const roundId = generateClientRoundId();
    handlingRoundRef.current = null;
    setNowMs(now);
    setState((prev) => ({
      ...prev,
      status: 'running',
      totalDurationMs: durationMs,
      remainingMs: durationMs,
      targetEndMs: now + durationMs,
      startedAtIso: new Date(now).toISOString(),
      currentRoundId: roundId,
    }));
    setAnnouncement(`${getPhaseLabel(state.phase)} started.`);
  }, [state.phase, state.durations]);

  const pause = useCallback(() => {
    if (state.status !== 'running') return;
    const now = Date.now();
    const remaining = computeRemainingMs({
      status: state.status,
      targetEndMs: state.targetEndMs,
      remainingMs: state.remainingMs,
      nowMs: now,
    });
    setNowMs(now);
    setState((prev) => ({
      ...prev,
      status: 'paused',
      targetEndMs: null,
      remainingMs: remaining,
    }));
    setAnnouncement(`${getPhaseLabel(state.phase)} paused.`);
  }, [state.status, state.targetEndMs, state.remainingMs, state.phase]);

  const resume = useCallback(() => {
    if (state.status !== 'paused') return;
    const now = Date.now();
    setNowMs(now);
    setState((prev) => ({
      ...prev,
      status: 'running',
      targetEndMs: now + prev.remainingMs,
    }));
    setAnnouncement(`${getPhaseLabel(state.phase)} resumed.`);
  }, [state.status, state.phase]);

  const reset = useCallback(() => {
    const durationMs = getPhaseDurationMs(state.phase, state.durations);
    handlingRoundRef.current = null;
    setState((prev) => ({
      ...prev,
      status: 'idle',
      targetEndMs: null,
      remainingMs: durationMs,
      totalDurationMs: durationMs,
      startedAtIso: null,
      currentRoundId: null,
      planContext: null,
    }));
    setAnnouncement(`${getPhaseLabel(state.phase)} reset.`);
  }, [state.phase, state.durations]);

  const advancePhaseWithoutLogging = useCallback(
    (skippedFocusUnderMinimum = false) => {
      const { nextPhase, nextRoundsInCycle } = getNextPhaseTransition(
        state.phase,
        state.completedFocusRoundsInCycle,
      );
      const nextDurationMs = getPhaseDurationMs(nextPhase, state.durations);
      handlingRoundRef.current = null;

      setState((prev) => ({
        ...prev,
        phase: nextPhase,
        status: 'idle',
        targetEndMs: null,
        remainingMs: nextDurationMs,
        totalDurationMs: nextDurationMs,
        startedAtIso: null,
        currentRoundId: null,
        planContext: null,
        completedFocusRoundsInCycle: nextRoundsInCycle,
      }));

      if (skippedFocusUnderMinimum) {
        toast({
          variant: 'info',
          title: 'Focus round skipped',
          description: `Elapsed time was under ${MIN_LOG_MINUTES} minutes, so no session was logged.`,
        });
      }
      setAnnouncement(`Switched to ${getPhaseLabel(nextPhase)}.`);
    },
    [state.phase, state.completedFocusRoundsInCycle, state.durations, toast],
  );

  const skip = useCallback(() => {
    if (state.phase === 'focus' && state.status !== 'idle') {
      const now = Date.now();
      const remaining = computeRemainingMs({
        status: state.status,
        targetEndMs: state.targetEndMs,
        remainingMs: state.remainingMs,
        nowMs: now,
      });
      const evalResult = evaluateFocusRoundLogging({
        phase: state.phase,
        totalDurationMs: state.totalDurationMs,
        remainingMs: remaining,
        skipped: true,
      });

      if (evalResult.shouldLog && state.currentRoundId) {
        if (state.status === 'running') {
          setNowMs(now);
          setState((prev) => ({
            ...prev,
            status: 'paused',
            targetEndMs: null,
            remainingMs: remaining,
          }));
        }
        setPendingSkipPrompt({
          elapsedMinutes: evalResult.durationMinutes,
          roundId: state.currentRoundId,
          subjectId: state.subjectId,
          note: state.note,
          startedAtIso: state.startedAtIso,
          planContext: state.planContext,
        });
        return;
      }

      advancePhaseWithoutLogging(true);
      return;
    }

    advancePhaseWithoutLogging(false);
  }, [state, advancePhaseWithoutLogging]);

  const confirmSkipAndLog = useCallback(() => {
    if (!pendingSkipPrompt) return;
    const prompt = pendingSkipPrompt;
    setPendingSkipPrompt(null);

    const { nextPhase, nextRoundsInCycle } = getNextPhaseTransition(
      state.phase,
      state.completedFocusRoundsInCycle,
    );
    const nextDurationMs = getPhaseDurationMs(nextPhase, state.durations);
    const todayKey = getTodayKey(timeZone);

    void logCompletedFocusSession({
      roundId: prompt.roundId,
      durationMinutes: prompt.elapsedMinutes,
      subjectId: prompt.subjectId,
      note: prompt.note,
      startedAtIso: prompt.startedAtIso,
      planContext: prompt.planContext,
    });

    setState((prev) => ({
      ...prev,
      phase: nextPhase,
      status: 'idle',
      targetEndMs: null,
      remainingMs: nextDurationMs,
      totalDurationMs: nextDurationMs,
      startedAtIso: null,
      currentRoundId: null,
      planContext: null,
      completedFocusRoundsInCycle: nextRoundsInCycle,
      completedDateKey: todayKey,
      completedFocusRoundsToday:
        (prev.completedDateKey === todayKey ? prev.completedFocusRoundsToday : 0) + 1,
    }));

    toast({
      variant: 'success',
      title: `Logged ${prompt.elapsedMinutes}m focus session`,
      description: `Switched to ${getPhaseLabel(nextPhase)}.`,
    });
    setAnnouncement(`Logged ${prompt.elapsedMinutes} minutes. Switched to ${getPhaseLabel(nextPhase)}.`);
  }, [
    pendingSkipPrompt,
    state.phase,
    state.completedFocusRoundsInCycle,
    state.durations,
    timeZone,
    logCompletedFocusSession,
    toast,
  ]);

  const selectPhase = useCallback(
    (nextPhase: PomodoroPhase) => {
      if (state.status !== 'idle') return;
      const nextDurationMs = getPhaseDurationMs(nextPhase, state.durations);
      setState((prev) => ({
        ...prev,
        phase: nextPhase,
        remainingMs: nextDurationMs,
        totalDurationMs: nextDurationMs,
        targetEndMs: null,
        currentRoundId: null,
      }));
      setAnnouncement(`Selected ${getPhaseLabel(nextPhase)}.`);
    },
    [state.status, state.durations],
  );

  const updateDurations = useCallback((next: Partial<PomodoroDurations>) => {
    setState((prev) => {
      const merged: PomodoroDurations = {
        focusMinutes: clampDurationMinutes(
          next.focusMinutes ?? prev.durations.focusMinutes,
          prev.durations.focusMinutes,
        ),
        shortBreakMinutes: clampDurationMinutes(
          next.shortBreakMinutes ?? prev.durations.shortBreakMinutes,
          prev.durations.shortBreakMinutes,
        ),
        longBreakMinutes: clampDurationMinutes(
          next.longBreakMinutes ?? prev.durations.longBreakMinutes,
          prev.durations.longBreakMinutes,
        ),
      };

      if (prev.status === 'idle') {
        const nextMs = getPhaseDurationMs(prev.phase, merged);
        return {
          ...prev,
          durations: merged,
          remainingMs: nextMs,
          totalDurationMs: nextMs,
        };
      }
      return {
        ...prev,
        durations: merged,
      };
    });
  }, []);

  const setSubjectId = useCallback((subjectId: string) => {
    setState((prev) => ({ ...prev, subjectId }));
  }, []);

  const setNote = useCallback((note: string) => {
    setState((prev) => ({ ...prev, note }));
  }, []);

  const toggleSound = useCallback(() => {
    setState((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }));
  }, []);

  const toggleNotifications = useCallback(async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      toast({
        variant: 'info',
        title: 'Browser notifications unavailable',
        description: 'This browser does not support desktop notifications.',
      });
      return;
    }

    if (state.notificationsEnabled) {
      setState((prev) => ({ ...prev, notificationsEnabled: false }));
      return;
    }

    let permission = Notification.permission;
    if (permission === 'default') {
      permission = await Notification.requestPermission();
    }
    setNotifPermission(permission);

    if (permission === 'granted') {
      setState((prev) => ({ ...prev, notificationsEnabled: true }));
      toast({ variant: 'success', title: 'Focus notifications enabled' });
    } else {
      setState((prev) => ({ ...prev, notificationsEnabled: false }));
      toast({
        variant: 'error',
        title: 'Notification permission denied',
        description: 'Enable notifications in browser site settings to receive round alerts.',
      });
    }
  }, [state.notificationsEnabled, toast]);

  const startFocusFromPlanBlock = useCallback(
    (params: {
      subjectId?: string;
      durationMinutes: number;
      note: string;
      planId: string;
      blockId: string;
      blockTitle: string;
    }) => {
      const clampedMins = clampDurationMinutes(params.durationMinutes, 25);
      const durationMs = clampedMins * 60_000;
      const now = Date.now();
      const roundId = generateClientRoundId();
      handlingRoundRef.current = null;
      setNowMs(now);
      setState((prev) => ({
        ...prev,
        phase: 'focus',
        status: 'running',
        durations: {
          ...prev.durations,
          focusMinutes: clampedMins,
        },
        totalDurationMs: durationMs,
        remainingMs: durationMs,
        targetEndMs: now + durationMs,
        startedAtIso: new Date(now).toISOString(),
        currentRoundId: roundId,
        subjectId: params.subjectId ?? '',
        note: params.note.slice(0, 200),
        planContext: {
          planId: params.planId,
          blockId: params.blockId,
          blockTitle: params.blockTitle,
        },
      }));
      setAnnouncement(`Focus timer started for ${params.blockTitle}, ${clampedMins} minutes.`);
    },
    [],
  );

  const startDevQuickRound = useMemo(() => {
    if (!import.meta.env.DEV) return undefined;
    return () => {
      const now = Date.now();
      const durationMs = 10_000;
      const roundId = generateClientRoundId();
      handlingRoundRef.current = null;
      setNowMs(now);
      setState((prev) => ({
        ...prev,
        status: 'running',
        totalDurationMs: durationMs,
        remainingMs: durationMs,
        targetEndMs: now + durationMs,
        startedAtIso: new Date(now).toISOString(),
        currentRoundId: roundId,
      }));
      setAnnouncement(`Started 10-second development test round.`);
    };
  }, []);

  const value = useMemo<PomodoroContextValue>(
    () => ({
      phase: state.phase,
      status: state.status,
      durations: state.durations,
      remainingMs: liveRemainingMs,
      totalDurationMs: state.totalDurationMs,
      completedFocusRoundsInCycle: state.completedFocusRoundsInCycle,
      completedFocusRoundsToday: state.completedFocusRoundsToday,
      subjectId: state.subjectId,
      note: state.note,
      planContext: state.planContext,
      soundEnabled: state.soundEnabled,
      notificationsEnabled: state.notificationsEnabled,
      notificationPermission: notifPermission,
      start,
      pause,
      resume,
      reset,
      skip,
      selectPhase,
      updateDurations,
      setSubjectId,
      setNote,
      toggleSound,
      toggleNotifications,
      startFocusFromPlanBlock,
      startDevQuickRound,
    }),
    [
      state.phase,
      state.status,
      state.durations,
      liveRemainingMs,
      state.totalDurationMs,
      state.completedFocusRoundsInCycle,
      state.completedFocusRoundsToday,
      state.subjectId,
      state.note,
      state.planContext,
      state.soundEnabled,
      state.notificationsEnabled,
      notifPermission,
      start,
      pause,
      resume,
      reset,
      skip,
      selectPhase,
      updateDurations,
      setSubjectId,
      setNote,
      toggleSound,
      toggleNotifications,
      startFocusFromPlanBlock,
      startDevQuickRound,
    ],
  );

  return (
    <PomodoroContext.Provider value={value}>
      {children}

      {/* Live region announces phase changes only, never per-second ticks */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      {/* Early Skip Confirmation */}
      <Dialog
        open={Boolean(pendingSkipPrompt)}
        onClose={() => setPendingSkipPrompt(null)}
        title="Skip focus round early?"
        description={
          pendingSkipPrompt
            ? `You have focused for ${pendingSkipPrompt.elapsedMinutes} minute${
                pendingSkipPrompt.elapsedMinutes === 1 ? '' : 's'
              }. Log this elapsed time before skipping?`
            : undefined
        }
      >
        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={() => setPendingSkipPrompt(null)}>
            Keep focusing
          </Button>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              setPendingSkipPrompt(null);
              advancePhaseWithoutLogging(false);
            }}
          >
            Skip without logging
          </Button>
          <Button type="button" variant="gradient" onClick={confirmSkipAndLog}>
            Log {pendingSkipPrompt?.elapsedMinutes ?? 0}m &amp; Skip
          </Button>
        </div>
      </Dialog>

      {/* Plan My Day Block Completion Confirmation */}
      <ConfirmDialog
        open={Boolean(pendingPlanConfirm)}
        onClose={() => setPendingPlanConfirm(null)}
        onConfirm={() => {
          if (pendingPlanConfirm) {
            markPlanBlockDoneMutation.mutate({
              planId: pendingPlanConfirm.planId,
              blockId: pendingPlanConfirm.blockId,
            });
          }
        }}
        title="Mark planned block as done?"
        description={
          pendingPlanConfirm
            ? `Your focus session was logged. Would you also like to mark "${pendingPlanConfirm.blockTitle}" as done in Plan My Day?`
            : 'Mark this planned block as done?'
        }
        confirmLabel="Mark Block Done"
        tone="default"
        isPending={markPlanBlockDoneMutation.isPending}
      />
    </PomodoroContext.Provider>
  );
}

export function usePomodoro(): PomodoroContextValue {
  const ctx = useContext(PomodoroContext);
  if (!ctx) {
    throw new Error('usePomodoro must be used within PomodoroProvider');
  }
  return ctx;
}
