import { Timer } from 'lucide-react';
import { Link } from 'react-router-dom';
import { usePomodoro } from '../../context/PomodoroContext';
import { formatTimerClock, getPhaseLabel } from '../../lib/pomodoro';
import { cn } from '../../lib/utils';

interface ActiveTimerChipProps {
  className?: string;
}

export function ActiveTimerChip({ className }: ActiveTimerChipProps) {
  const { status, phase, remainingMs } = usePomodoro();

  if (status !== 'running') {
    return null;
  }

  const label = getPhaseLabel(phase);
  const formatted = formatTimerClock(remainingMs);

  return (
    <Link
      to="/productivity#focus-timer"
      aria-label={`${label} timer running: ${formatted} remaining. Click to open timer.`}
      className={cn(
        'inline-flex h-9 items-center gap-2 rounded-control border border-primary/35 bg-primary/10 px-2.5 text-xs font-semibold text-primary shadow-orbit-sm transition-colors hover:bg-primary/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 sm:px-3',
        className,
      )}
    >
      <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75 motion-reduce:hidden" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
      </span>
      <Timer className="h-3.5 w-3.5 shrink-0" />
      <span className="hidden sm:inline">{label}</span>
      <span className="font-mono tabular-nums">{formatted}</span>
    </Link>
  );
}
