import { cn } from '../../lib/utils';

export type ProgressTone = 'accent' | 'success' | 'warning' | 'danger';

interface ProgressBarProps {
  value: number;
  tone?: ProgressTone;
  size?: 'sm' | 'md' | 'lg';
  ariaLabel?: string;
  className?: string;
}

const FILL_CLASSES: Record<ProgressTone, string> = {
  accent: 'bg-primary',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-destructive',
};

const HEIGHT_CLASSES = {
  sm: 'h-1.5',
  md: 'h-2',
  lg: 'h-2.5',
};

export function ProgressBar({
  value,
  tone = 'accent',
  size = 'md',
  ariaLabel,
  className,
}: ProgressBarProps) {
  const clamped = Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0));

  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(clamped)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={ariaLabel ?? `${Math.round(clamped)}%`}
      className={cn(
        'w-full overflow-hidden rounded-full bg-muted',
        HEIGHT_CLASSES[size],
        className,
      )}
    >
      <div
        className={cn(
          'h-full rounded-full transition-[width] duration-200 ease-orbit',
          FILL_CLASSES[tone],
        )}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}
