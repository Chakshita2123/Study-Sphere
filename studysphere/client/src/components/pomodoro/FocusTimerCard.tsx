import { useId, useState } from 'react';
import {
  Bell,
  BellOff,
  Pause,
  Play,
  RotateCcw,
  Settings2,
  SkipForward,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { SubjectDto } from '@shared/types/domain';
import { usePomodoro } from '../../context/PomodoroContext';
import {
  FOCUS_ROUNDS_PER_CYCLE,
  formatTimerClock,
  getPhaseLabel,
  MAX_DURATION_MINUTES,
  MIN_DURATION_MINUTES,
  type PomodoroPhase,
} from '../../lib/pomodoro';
import { cn } from '../../lib/utils';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent } from '../ui/card';
import { Input, Label, Select } from '../ui/input';

interface FocusTimerCardProps {
  subjects: SubjectDto[];
  roundsTodayFromServer?: number;
}

const PHASES: Array<{ id: PomodoroPhase; label: string }> = [
  { id: 'focus', label: 'Focus' },
  { id: 'short_break', label: 'Short Break' },
  { id: 'long_break', label: 'Long Break' },
];

export function FocusTimerCard({ subjects, roundsTodayFromServer }: FocusTimerCardProps) {
  const {
    phase,
    status,
    durations,
    remainingMs,
    totalDurationMs,
    completedFocusRoundsInCycle,
    completedFocusRoundsToday,
    subjectId,
    note,
    planContext,
    soundEnabled,
    notificationsEnabled,
    autoStartBreaks,
    notificationPermission,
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
    startDevQuickRound,
  } = usePomodoro();

  const [settingsOpen, setSettingsOpen] = useState(false);
  const gradientId = useId();

  const ringSize = 184;
  const strokeWidth = 10;
  const radius = (ringSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress =
    totalDurationMs > 0
      ? Math.min(1, Math.max(0, (totalDurationMs - remainingMs) / totalDurationMs))
      : 0;
  const strokeOffset = circumference * (1 - progress);

  const roundsToday = Math.max(completedFocusRoundsToday, roundsTodayFromServer ?? 0);
  const currentRoundNumber =
    phase === 'focus' ? Math.min(FOCUS_ROUNDS_PER_CYCLE, completedFocusRoundsInCycle + 1) : completedFocusRoundsInCycle || FOCUS_ROUNDS_PER_CYCLE;

  const isRunning = status === 'running';
  const isPaused = status === 'paused';
  const isIdle = status === 'idle';
  const selectedSubject = subjectId ? subjects.find((s) => s.id === subjectId) : undefined;

  return (
    <Card id="focus-timer" className="overflow-hidden border-primary/20 bg-card shadow-orbit-md">
      <CardContent className="p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                Pomodoro Focus Timer
              </p>
              <Badge variant="secondary" className="tabular-nums">
                Round {currentRoundNumber} of {FOCUS_ROUNDS_PER_CYCLE}
              </Badge>
              <Badge variant="brand" className="tabular-nums">
                {roundsToday} {roundsToday === 1 ? 'round' : 'rounds'} today
              </Badge>
            </div>
            {planContext && (
              <p className="mt-1 truncate text-xs text-muted-foreground">
                Linked to Plan My Day:{' '}
                <span className="font-semibold text-foreground">{planContext.blockTitle}</span>
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              size="icon"
              variant="outline"
              onClick={toggleSound}
              aria-label={soundEnabled ? 'Mute timer chime' : 'Unmute timer chime'}
              aria-pressed={!soundEnabled}
              title={soundEnabled ? 'Sound on' : 'Muted'}
            >
              {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
            </Button>

            <Button
              type="button"
              size="sm"
              variant={notificationsEnabled ? 'default' : 'outline'}
              onClick={() => void toggleNotifications()}
              aria-pressed={notificationsEnabled}
              aria-label="Notify me when round ends"
            >
              {notificationsEnabled ? (
                <Bell className="h-3.5 w-3.5" />
              ) : (
                <BellOff className="h-3.5 w-3.5" />
              )}
              <span className="hidden sm:inline">Notify me</span>
            </Button>

            <Button
              type="button"
              size="icon"
              variant={settingsOpen ? 'default' : 'outline'}
              onClick={() => setSettingsOpen((prev) => !prev)}
              aria-expanded={settingsOpen}
              aria-label="Timer duration settings"
              title="Timer settings"
            >
              <Settings2 className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-1.5 sm:justify-start">
          <div
            role="tablist"
            aria-label="Timer mode"
            className="inline-flex w-full flex-wrap gap-1 rounded-control border bg-muted/50 p-1 sm:w-auto"
          >
            {PHASES.map((item) => {
              const active = phase === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  disabled={!isIdle}
                  onClick={() => selectPhase(item.id)}
                  className={cn(
                    'flex-1 rounded-[9px] px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-60 sm:flex-initial',
                    active
                      ? 'bg-card text-foreground shadow-orbit-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Ring + Controls + Subject/Note */}
        <div className="mt-6 grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
          {/* Progress Ring */}
          <div className="flex flex-col items-center justify-center lg:col-span-5">
            <div
              className="relative inline-flex items-center justify-center"
              style={{ width: ringSize, height: ringSize }}
            >
              <svg
                width={ringSize}
                height={ringSize}
                viewBox={`0 0 ${ringSize} ${ringSize}`}
                className="-rotate-90"
                aria-hidden="true"
              >
                <defs>
                  <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#14B8A6" />
                    <stop offset="100%" stopColor="#4F46E5" />
                  </linearGradient>
                </defs>
                <circle
                  cx={ringSize / 2}
                  cy={ringSize / 2}
                  r={radius}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={strokeWidth}
                  className="text-muted/70"
                />
                <circle
                  cx={ringSize / 2}
                  cy={ringSize / 2}
                  r={radius}
                  fill="none"
                  stroke={`url(#${gradientId})`}
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={strokeOffset}
                  className="transition-[stroke-dashoffset] duration-300 ease-linear motion-reduce:transition-none"
                />
              </svg>

              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {getPhaseLabel(phase)}
                </span>
                <span className="mt-0.5 font-display text-4xl font-bold tracking-tight text-foreground tabular-nums">
                  {formatTimerClock(remainingMs)}
                </span>
                <span className="mt-1 text-[11px] font-medium text-muted-foreground">
                  {isRunning ? 'In progress' : isPaused ? 'Paused' : 'Ready'}
                </span>
              </div>
            </div>

            {/* 4-round cycle dots */}
            <div className="mt-3 flex items-center gap-2" aria-label="Focus cycle progress">
              {Array.from({ length: FOCUS_ROUNDS_PER_CYCLE }, (_, idx) => {
                const filled = idx < completedFocusRoundsInCycle;
                return (
                  <span
                    key={idx}
                    className={cn(
                      'h-2 w-2 rounded-full transition-colors',
                      filled ? 'bg-primary' : 'bg-muted-foreground/30',
                    )}
                  />
                );
              })}
            </div>
          </div>

          {/* Subject / Note + Action Buttons */}
          <div className="space-y-4 lg:col-span-7">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="pomo-subject">Subject (optional)</Label>
                <Select
                  id="pomo-subject"
                  value={subjectId}
                  disabled={phase !== 'focus' && !isIdle}
                  onChange={(e) => setSubjectId(e.target.value)}
                >
                  <option value="">General Focus (no subject)</option>
                  {subjects.map((subj) => (
                    <option key={subj.id} value={subj.id}>
                      {subj.code} — {subj.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <Label htmlFor="pomo-note">Focus Note (optional)</Label>
                <Input
                  id="pomo-note"
                  placeholder="e.g., B+ tree problems"
                  maxLength={200}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </div>
            </div>

            {selectedSubject && (
              <p className="flex items-center gap-2 text-xs text-muted-foreground">
                <span
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: selectedSubject.color }}
                />
                <span>
                  Logging focus rounds under{' '}
                  <strong className="text-foreground">
                    {selectedSubject.code} · {selectedSubject.name}
                  </strong>
                </span>
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              {isIdle && (
                <Button type="button" variant="gradient" size="lg" onClick={start}>
                  <Play className="h-4 w-4" />
                  Start {getPhaseLabel(phase)}
                </Button>
              )}

              {isRunning && (
                <Button type="button" variant="gradient" size="lg" onClick={pause}>
                  <Pause className="h-4 w-4" />
                  Pause
                </Button>
              )}

              {isPaused && (
                <Button type="button" variant="gradient" size="lg" onClick={resume}>
                  <Play className="h-4 w-4" />
                  Resume
                </Button>
              )}

              <Button
                type="button"
                variant="outline"
                size="lg"
                disabled={isIdle}
                onClick={reset}
              >
                <RotateCcw className="h-4 w-4" />
                Reset
              </Button>

              <Button type="button" variant="outline" size="lg" onClick={skip}>
                <SkipForward className="h-4 w-4" />
                Skip
              </Button>

              {import.meta.env.DEV && startDevQuickRound && isIdle && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={startDevQuickRound}
                  title="Development-only 10-second round to test timer completion alerts"
                >
                  <Sparkles className="h-3.5 w-3.5 text-primary" />
                  10s Dev Test
                </Button>
              )}
            </div>

            {notificationPermission === 'denied' && (
              <p className="text-xs text-muted-foreground">
                Browser notifications are blocked in site settings; in-app toasts and chime will
                still alert you.
              </p>
            )}
          </div>
        </div>

        {/* Collapsible Durations Settings */}
        {settingsOpen && (
          <div className="mt-5 rounded-card border bg-background/60 p-4">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Timer Durations ({MIN_DURATION_MINUTES}–{MAX_DURATION_MINUTES} minutes)
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <Label htmlFor="pomo-focus-min">Focus (min)</Label>
                <Input
                  id="pomo-focus-min"
                  type="number"
                  min={MIN_DURATION_MINUTES}
                  max={MAX_DURATION_MINUTES}
                  className="tabular-nums"
                  value={durations.focusMinutes}
                  onChange={(e) =>
                    updateDurations({ focusMinutes: Number(e.target.value) })
                  }
                />
              </div>

              <div>
                <Label htmlFor="pomo-short-min">Short Break (min)</Label>
                <Input
                  id="pomo-short-min"
                  type="number"
                  min={MIN_DURATION_MINUTES}
                  max={MAX_DURATION_MINUTES}
                  className="tabular-nums"
                  value={durations.shortBreakMinutes}
                  onChange={(e) =>
                    updateDurations({ shortBreakMinutes: Number(e.target.value) })
                  }
                />
              </div>

              <div>
                <Label htmlFor="pomo-long-min">Long Break (min)</Label>
                <Input
                  id="pomo-long-min"
                  type="number"
                  min={MIN_DURATION_MINUTES}
                  max={MAX_DURATION_MINUTES}
                  className="tabular-nums"
                  value={durations.longBreakMinutes}
                  onChange={(e) =>
                    updateDurations({ longBreakMinutes: Number(e.target.value) })
                  }
                />
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between gap-3 border-t pt-3">
              <div>
                <p className="text-sm font-medium text-foreground">Auto-start breaks</p>
                <p className="text-xs text-muted-foreground">
                  Automatically start Short or Long Break when a focus round completes.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={autoStartBreaks}
                aria-label="Auto-start breaks"
                onClick={toggleAutoStartBreaks}
                className={cn(
                  'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                  autoStartBreaks
                    ? 'border-primary bg-primary'
                    : 'border-border bg-muted',
                )}
              >
                <span
                  className={cn(
                    'inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform motion-reduce:transition-none',
                    autoStartBreaks ? 'translate-x-6' : 'translate-x-1',
                  )}
                />
              </button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
