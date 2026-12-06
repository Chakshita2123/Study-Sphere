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
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Coffee, Play, Sparkles } from 'lucide-react';
import { dashboardKeys, getDashboardApi } from '../api/dashboard.api';
import { getTodayPlanApi, planKeys, updatePlanBlockStatusApi } from '../api/plans.api';
import {
  createSessionApi,
  getSessionAnalyticsApi,
  recordFocusInterruptionApi,
  sessionKeys,
} from '../api/sessions.api';
import { listSubjectsApi, subjectKeys } from '../api/subjects.api';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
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
  autoStartBreaks: boolean;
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

interface FocusCompletionSummary {
  subjectId: string;
  durationMinutes: number;
  roundsCompletedToday: number;
  nextBreakPhase: 'short_break' | 'long_break';
  autoStartedBreak: boolean;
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
  autoStartBreaks: boolean;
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
  toggleAutoStartBreaks: () => void;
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
    autoStartBreaks: false,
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
      autoStartBreaks:
        typeof parsed.autoStartBreaks === 'boolean' ? parsed.autoStartBreaks : false,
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
  const [completionSummary, setCompletionSummary] = useState<FocusCompletionSummary | null>(null);
  const [summaryPlanMarkedDone, setSummaryPlanMarkedDone] = useState(false);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(
    () => (typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported'),
  );

  // Guard against double completion / double logging across rapid ticks or refreshes
  const handlingRoundRef = useRef<string | null>(null);
  const loggedRoundIdsRef = useRef<Set<string>>(new Set(state.loggedRoundIds));
  const recordedInterruptionIdsRef = useRef<Set<string>>(new Set());

  const summaryOpen = Boolean(completionSummary);
  const subjectsQuery = useQuery({
    queryKey: subjectKeys.all,
    queryFn: listSubjectsApi,
    enabled: summaryOpen && Boolean(user),
  });
  const dashboardQuery = useQuery({
    queryKey: dashboardKeys.all,
    queryFn: getDashboardApi,
    enabled: summaryOpen && Boolean(user),
  });
  const todayPlanQuery = useQuery({
    queryKey: planKeys.today,
    queryFn: getTodayPlanApi,
    enabled: summaryOpen && Boolean(user),
  });
  const analyticsSummaryQuery = useQuery({
    queryKey: sessionKeys.analytics(7),
    queryFn: () => getSessionAnalyticsApi(7),
    enabled: summaryOpen && Boolean(user),
  });

  // Reload user-scoped state when active user changes
  useEffect(() => {
    const loaded = loadStoredState(storageKey, timeZone);
    loggedRoundIdsRef.current = new Set(loaded.loggedRoundIds);
    recordedInterruptionIdsRef.current = new Set();
    handlingRoundRef.current = null;
    setState(loaded);
    setCompletionSummary(null);
    setSummaryPlanMarkedDone(false);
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
      void queryClient.invalidateQueries({ queryKey: planKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      void queryClient.invalidateQueries({ queryKey: sessionKeys.all });
      setSummaryPlanMarkedDone(true);
      toast({ variant: 'success', title: 'Plan block marked done' });
    },
    onError: () => {
      toast({ variant: 'error', title: 'Could not mark plan block done' });
    },
  });

  const recordInterruption = useCallback(
    async (params: {
      roundId: string;
      subjectId: string;
      elapsedMinutes: number;
      reason: 'reset' | 'skipped' | 'cancelled';
    }) => {
      if (!user) return;
      const { roundId, subjectId, elapsedMinutes, reason } = params;
      if (
        loggedRoundIdsRef.current.has(roundId) ||
        recordedInterruptionIdsRef.current.has(roundId)
      ) {
        return;
      }
      recordedInterruptionIdsRef.current.add(roundId);
      try {
        await recordFocusInterruptionApi({
          clientRoundId: roundId,
          ...(subjectId ? { subjectId } : {}),
          elapsedMinutes,
          dateKey: getTodayKey(timeZone),
          reason,
        });
        void queryClient.invalidateQueries({ queryKey: sessionKeys.all });
      } catch {
        recordedInterruptionIdsRef.current.delete(roundId);
      }
    },
    [queryClient, timeZone, user],
  );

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
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: sessionKeys.all }),
          queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
          queryClient.invalidateQueries({ queryKey: planKeys.all }),
        ]);
      } catch {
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
    (
      finishedPhase: PomodoroPhase,
      nextPhase: PomodoroPhase,
      loggedMinutes: number,
      autoStarted: boolean,
    ) => {
      const finishedLabel = getPhaseLabel(finishedPhase);
      const nextLabel = getPhaseLabel(nextPhase);
      const body =
        finishedPhase === 'focus'
          ? loggedMinutes > 0
            ? `Logged ${loggedMinutes} minutes. ${autoStarted ? `${nextLabel} started.` : `Up next: ${nextLabel}.`}`
            : `Round complete. ${autoStarted ? `${nextLabel} started.` : `Up next: ${nextLabel}.`}`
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
      const now = Date.now();
      const autoStartBreak =
        snapshot.phase === 'focus' &&
        snapshot.autoStartBreaks &&
        (nextPhase === 'short_break' || nextPhase === 'long_break');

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

      const nextRoundsToday = focusCompleted
        ? (snapshot.completedDateKey === todayKey ? snapshot.completedFocusRoundsToday : 0) + 1
        : snapshot.completedDateKey === todayKey
          ? snapshot.completedFocusRoundsToday
          : 0;

      if (snapshot.phase === 'focus' && (nextPhase === 'short_break' || nextPhase === 'long_break')) {
        setSummaryPlanMarkedDone(false);
        setCompletionSummary({
          subjectId: snapshot.subjectId,
          durationMinutes: loggingEval.shouldLog
            ? loggingEval.durationMinutes
            : Math.round(snapshot.totalDurationMs / 60_000),
          roundsCompletedToday: nextRoundsToday,
          nextBreakPhase: nextPhase,
          autoStartedBreak: autoStartBreak,
          planContext: snapshot.planContext,
        });
      }

      setState((prev) => ({
        ...prev,
        phase: nextPhase,
        status: autoStartBreak ? 'running' : 'idle',
        targetEndMs: autoStartBreak ? now + nextDurationMs : null,
        remainingMs: nextDurationMs,
        totalDurationMs: nextDurationMs,
        startedAtIso: autoStartBreak ? new Date(now).toISOString() : null,
        currentRoundId: autoStartBreak ? generateClientRoundId() : null,
        planContext: null,
        completedFocusRoundsInCycle: nextRoundsInCycle,
        completedDateKey: todayKey,
        completedFocusRoundsToday: nextRoundsToday,
      }));

      notifyPhaseFinished(snapshot.phase, nextPhase, loggingEval.durationMinutes, autoStartBreak);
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
    setCompletionSummary(null);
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
    if (state.phase === 'focus' && state.status !== 'idle' && state.currentRoundId) {
      const remaining = computeRemainingMs({
        status: state.status,
        targetEndMs: state.targetEndMs,
        remainingMs: state.remainingMs,
        nowMs: Date.now(),
      });
      const elapsedMinutes = Math.floor(
        Math.max(0, state.totalDurationMs - remaining) / 60_000,
      );
      void recordInterruption({
        roundId: state.currentRoundId,
        subjectId: state.subjectId,
        elapsedMinutes,
        reason: 'reset',
      });
    }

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
  }, [
    state.phase,
    state.status,
    state.currentRoundId,
    state.targetEndMs,
    state.remainingMs,
    state.totalDurationMs,
    state.subjectId,
    state.durations,
    recordInterruption,
  ]);

  const advancePhaseWithoutLogging = useCallback(
    (skippedFocus: boolean, elapsedMinutes = 0, roundId: string | null = null) => {
      if (skippedFocus && roundId) {
        void recordInterruption({
          roundId,
          subjectId: state.subjectId,
          elapsedMinutes,
          reason: 'skipped',
        });
      }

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

      if (skippedFocus) {
        toast({
          variant: 'info',
          title: 'Focus round skipped',
          description: `Under ${MIN_LOG_MINUTES} minutes or skipped without logging — recorded as interrupted.`,
        });
      }
      setAnnouncement(`Switched to ${getPhaseLabel(nextPhase)}.`);
    },
    [
      state.phase,
      state.completedFocusRoundsInCycle,
      state.durations,
      state.subjectId,
      recordInterruption,
      toast,
    ],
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

      const elapsedMinutes = Math.floor(
        Math.max(0, state.totalDurationMs - remaining) / 60_000,
      );
      advancePhaseWithoutLogging(true, elapsedMinutes, state.currentRoundId);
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
    const now = Date.now();
    const autoStartBreak =
      state.autoStartBreaks && (nextPhase === 'short_break' || nextPhase === 'long_break');

    void logCompletedFocusSession({
      roundId: prompt.roundId,
      durationMinutes: prompt.elapsedMinutes,
      subjectId: prompt.subjectId,
      note: prompt.note,
      startedAtIso: prompt.startedAtIso,
      planContext: prompt.planContext,
    });

    const nextRoundsToday =
      (state.completedDateKey === todayKey ? state.completedFocusRoundsToday : 0) + 1;

    if (nextPhase === 'short_break' || nextPhase === 'long_break') {
      setSummaryPlanMarkedDone(false);
      setCompletionSummary({
        subjectId: prompt.subjectId,
        durationMinutes: prompt.elapsedMinutes,
        roundsCompletedToday: nextRoundsToday,
        nextBreakPhase: nextPhase,
        autoStartedBreak: autoStartBreak,
        planContext: prompt.planContext,
      });
    }

    setState((prev) => ({
      ...prev,
      phase: nextPhase,
      status: autoStartBreak ? 'running' : 'idle',
      targetEndMs: autoStartBreak ? now + nextDurationMs : null,
      remainingMs: nextDurationMs,
      totalDurationMs: nextDurationMs,
      startedAtIso: autoStartBreak ? new Date(now).toISOString() : null,
      currentRoundId: autoStartBreak ? generateClientRoundId() : null,
      planContext: null,
      completedFocusRoundsInCycle: nextRoundsInCycle,
      completedDateKey: todayKey,
      completedFocusRoundsToday: nextRoundsToday,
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
    state.autoStartBreaks,
    state.completedDateKey,
    state.completedFocusRoundsToday,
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

  const toggleAutoStartBreaks = useCallback(() => {
    setState((prev) => ({ ...prev, autoStartBreaks: !prev.autoStartBreaks }));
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
      setCompletionSummary(null);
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

  const startNextFocusFromSummary = useCallback(
    (recommended?: {
      subjectId?: string;
      durationMinutes?: number;
      note?: string;
      planBlock?: PlanBlockLink;
    }) => {
      setCompletionSummary(null);
      if (recommended?.planBlock) {
        startFocusFromPlanBlock({
          subjectId: recommended.subjectId,
          durationMinutes: recommended.durationMinutes ?? state.durations.focusMinutes,
          note: recommended.note ?? recommended.planBlock.blockTitle,
          planId: recommended.planBlock.planId,
          blockId: recommended.planBlock.blockId,
          blockTitle: recommended.planBlock.blockTitle,
        });
        return;
      }

      const now = Date.now();
      const durationMs = getPhaseDurationMs('focus', state.durations);
      const roundId = generateClientRoundId();
      handlingRoundRef.current = null;
      setNowMs(now);
      setState((prev) => ({
        ...prev,
        phase: 'focus',
        status: 'running',
        totalDurationMs: durationMs,
        remainingMs: durationMs,
        targetEndMs: now + durationMs,
        startedAtIso: new Date(now).toISOString(),
        currentRoundId: roundId,
        subjectId: recommended?.subjectId ?? prev.subjectId,
        note: recommended?.note ?? prev.note,
        planContext: null,
      }));
      setAnnouncement('Started next focus round.');
    },
    [startFocusFromPlanBlock, state.durations],
  );

  const startBreakFromSummary = useCallback(() => {
    setCompletionSummary(null);
    if (state.status === 'running') {
      return;
    }
    const targetPhase: PomodoroPhase =
      state.phase === 'short_break' || state.phase === 'long_break'
        ? state.phase
        : 'short_break';
    const now = Date.now();
    const durationMs = getPhaseDurationMs(targetPhase, state.durations);
    const roundId = generateClientRoundId();
    handlingRoundRef.current = null;
    setNowMs(now);
    setState((prev) => ({
      ...prev,
      phase: targetPhase,
      status: 'running',
      totalDurationMs: durationMs,
      remainingMs: durationMs,
      targetEndMs: now + durationMs,
      startedAtIso: new Date(now).toISOString(),
      currentRoundId: roundId,
      planContext: null,
    }));
    setAnnouncement(`${getPhaseLabel(targetPhase)} started.`);
  }, [state.status, state.phase, state.durations]);

  const startDevQuickRound = useMemo(() => {
    if (!import.meta.env.DEV) return undefined;
    return () => {
      const now = Date.now();
      const durationMs = 10_000;
      const roundId = generateClientRoundId();
      handlingRoundRef.current = null;
      setCompletionSummary(null);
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
      setAnnouncement('Started 10-second development test round.');
    };
  }, []);

  // Compute completion summary view details
  const summarySubject = useMemo(() => {
    if (!completionSummary?.subjectId) return undefined;
    return (subjectsQuery.data ?? []).find((s) => s.id === completionSummary.subjectId);
  }, [completionSummary?.subjectId, subjectsQuery.data]);

  const nextRecommended = useMemo(() => {
    if (!completionSummary) return null;

    const pendingBlock = todayPlanQuery.data?.blocks.find(
      (b) =>
        b.type === 'study' &&
        b.status === 'pending' &&
        b.blockId !== completionSummary.planContext?.blockId,
    );

    if (pendingBlock && todayPlanQuery.data) {
      const subj = pendingBlock.subjectId
        ? (subjectsQuery.data ?? []).find((s) => s.id === pendingBlock.subjectId)
        : undefined;
      return {
        sourceLabel: 'Next in Plan My Day',
        title: pendingBlock.title,
        meta: `${subj ? `${subj.code} · ` : ''}${pendingBlock.startTime} (${pendingBlock.durationMinutes}m)`,
        subjectId: pendingBlock.subjectId,
        durationMinutes: pendingBlock.durationMinutes,
        note: pendingBlock.title,
        planBlock: {
          planId: todayPlanQuery.data.id,
          blockId: pendingBlock.blockId,
          blockTitle: pendingBlock.title,
        },
      };
    }

    const topMove = dashboardQuery.data?.nextMoves?.[0];
    if (topMove) {
      return {
        sourceLabel: 'Top Priority',
        title: topMove.title,
        meta: `${topMove.subjectCode} · ${topMove.why}`,
        subjectId: topMove.subjectId,
        durationMinutes: state.durations.focusMinutes,
        note: topMove.title,
      };
    }

    return null;
  }, [
    completionSummary,
    todayPlanQuery.data,
    dashboardQuery.data,
    subjectsQuery.data,
    state.durations.focusMinutes,
  ]);

  const dailyTargetHours = user?.dailyStudyTargetHours ?? 4;
  const serverTodayHours =
    analyticsSummaryQuery.data?.todayHours ?? dashboardQuery.data?.todayLoggedHours ?? 0;
  const todayHoursForSummary = Math.max(
    serverTodayHours,
    completionSummary && completionSummary.durationMinutes >= MIN_LOG_MINUTES
      ? Math.round((completionSummary.durationMinutes / 60) * 100) / 100
      : 0,
  );
  const summaryTargetPct = Math.min(
    100,
    Math.round((todayHoursForSummary / Math.max(0.5, dailyTargetHours)) * 100),
  );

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
      autoStartBreaks: state.autoStartBreaks,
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
      toggleAutoStartBreaks,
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
      state.autoStartBreaks,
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
      toggleAutoStartBreaks,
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
              const prompt = pendingSkipPrompt;
              setPendingSkipPrompt(null);
              advancePhaseWithoutLogging(
                true,
                prompt?.elapsedMinutes ?? 0,
                prompt?.roundId ?? null,
              );
            }}
          >
            Skip without logging
          </Button>
          <Button type="button" variant="gradient" onClick={confirmSkipAndLog}>
            Log {pendingSkipPrompt?.elapsedMinutes ?? 0}m &amp; Skip
          </Button>
        </div>
      </Dialog>

      {/* Focus Round Completion Summary */}
      <Dialog
        open={Boolean(completionSummary)}
        onClose={() => setCompletionSummary(null)}
        title="Focus round complete!"
        description={
          completionSummary?.autoStartedBreak
            ? `${getPhaseLabel(completionSummary.nextBreakPhase)} started automatically.`
            : `Great work. Ready for ${getPhaseLabel(completionSummary?.nextBreakPhase ?? 'short_break')} or another focus round.`
        }
      >
        {completionSummary && (
          <div className="space-y-4">
            {/* Subject + Minutes + Rounds Today */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div className="rounded-control border bg-background/70 p-3">
                <p className="text-[11px] font-medium text-muted-foreground">Subject</p>
                <p className="mt-0.5 truncate text-sm font-semibold text-foreground">
                  {summarySubject ? `${summarySubject.code} · ${summarySubject.name}` : 'General Focus'}
                </p>
              </div>
              <div className="rounded-control border bg-background/70 p-3">
                <p className="text-[11px] font-medium text-muted-foreground">Focused</p>
                <p className="mt-0.5 font-display text-lg font-bold tabular-nums text-foreground">
                  {completionSummary.durationMinutes} min
                </p>
              </div>
              <div className="rounded-control border bg-background/70 p-3">
                <p className="text-[11px] font-medium text-muted-foreground">Rounds Today</p>
                <p className="mt-0.5 font-display text-lg font-bold tabular-nums text-foreground">
                  {Math.max(
                    completionSummary.roundsCompletedToday,
                    analyticsSummaryQuery.data?.focusRoundsToday ?? 0,
                  )}
                </p>
              </div>
            </div>

            {/* Daily Study Target Progress */}
            <div className="space-y-1.5 rounded-control border bg-background/70 p-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-muted-foreground">Daily Study Target</span>
                <span className="font-semibold tabular-nums text-foreground">
                  {todayHoursForSummary}h / {dailyTargetHours}h ({summaryTargetPct}%)
                </span>
              </div>
              <div
                role="progressbar"
                aria-valuenow={summaryTargetPct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`Daily study target progress: ${summaryTargetPct}%`}
                className="h-2 w-full overflow-hidden rounded-full bg-muted"
              >
                <div
                  className="h-full rounded-full bg-orbit-gradient transition-all duration-300 motion-reduce:transition-none"
                  style={{ width: `${summaryTargetPct}%` }}
                />
              </div>
            </div>

            {/* Linked Plan My Day Block Confirmation */}
            {completionSummary.planContext && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-primary/25 bg-primary/[0.05] p-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                    Planned Block
                  </p>
                  <p className="truncate text-sm font-medium text-foreground">
                    {completionSummary.planContext.blockTitle}
                  </p>
                </div>
                {summaryPlanMarkedDone ? (
                  <Badge variant="success">Marked done</Badge>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={markPlanBlockDoneMutation.isPending}
                    onClick={() => {
                      if (completionSummary.planContext) {
                        markPlanBlockDoneMutation.mutate({
                          planId: completionSummary.planContext.planId,
                          blockId: completionSummary.planContext.blockId,
                        });
                      }
                    }}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-success" />
                    Mark block done
                  </Button>
                )}
              </div>
            )}

            {/* Next Recommended Item */}
            {nextRecommended && (
              <div className="rounded-control border bg-muted/40 p-3">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-primary">
                  <Sparkles className="h-3 w-3" />
                  <span>{nextRecommended.sourceLabel}</span>
                </div>
                <p className="mt-1 truncate text-sm font-semibold text-foreground">
                  {nextRecommended.title}
                </p>
                <p className="mt-0.5 truncate text-xs text-muted-foreground">
                  {nextRecommended.meta}
                </p>
              </div>
            )}

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCompletionSummary(null)}
              >
                Done
              </Button>
              {!completionSummary.autoStartedBreak && (
                <Button type="button" variant="outline" onClick={startBreakFromSummary}>
                  <Coffee className="h-4 w-4" />
                  Start break
                </Button>
              )}
              <Button
                type="button"
                variant="gradient"
                onClick={() => startNextFocusFromSummary(nextRecommended ?? undefined)}
              >
                <Play className="h-4 w-4" />
                Start next focus
              </Button>
            </div>
          </div>
        )}
      </Dialog>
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
