import { useId } from 'react';
import { cn } from '../../lib/utils';

export type ProgressRingTone = 'brand' | 'success' | 'warning' | 'danger';

interface ProgressRingProps {
  value: number;
  size?: number;
  strokeWidth?: number;
  tone?: ProgressRingTone;
  label?: string;
  sublabel?: string;
  className?: string;
}

const STROKE_COLORS: Record<Exclude<ProgressRingTone, 'brand'>, string> = {
  success: 'rgb(var(--orbit-success))',
  warning: 'rgb(var(--orbit-warning))',
  danger: 'rgb(var(--orbit-danger))',
};

export function ProgressRing({
  value,
  size = 84,
  strokeWidth = 7,
  tone = 'brand',
  label,
  sublabel,
  className,
}: ProgressRingProps) {
  const gradientId = useId();
  const clamped = Math.min(100, Math.max(0, Number.isFinite(value) ? value : 0));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  const rounded = Math.round(clamped);
  const computedAriaLabel = label
    ? label.includes('%')
      ? label
      : `${label}: ${rounded}%`
    : `${rounded}%`;

  return (
    <div
      className={cn('relative inline-flex items-center justify-center', className)}
      style={{ width: size, height: size }}
      role="progressbar"
      aria-valuenow={rounded}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={computedAriaLabel}
    >
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#14B8A6" />
            <stop offset="100%" stopColor="#4F46E5" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgb(var(--orbit-border))"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={tone === 'brand' ? `url(#${gradientId})` : STROKE_COLORS[tone]}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-[stroke-dashoffset] duration-200 ease-orbit"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="font-display text-sm font-bold leading-none text-foreground tabular-nums">
          {label ?? `${Math.round(clamped)}%`}
        </span>
        {sublabel && (
          <span className="mt-0.5 text-[10px] font-medium text-muted-foreground">
            {sublabel}
          </span>
        )}
      </div>
    </div>
  );
}
