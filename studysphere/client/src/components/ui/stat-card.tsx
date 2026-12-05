import type { LucideIcon } from 'lucide-react';
import { cn } from '../../lib/utils';
import { Card, CardContent } from './card';

type StatTone = 'default' | 'success' | 'warning' | 'danger' | 'info';

interface StatCardProps {
  label: string;
  value: string | number;
  helper?: string;
  icon?: LucideIcon;
  tone?: StatTone;
  className?: string;
}

const TONE_ICON_STYLES: Record<StatTone, string> = {
  default: 'bg-primary/10 text-primary',
  success: 'bg-success/10 text-emerald-700 dark:text-success',
  warning: 'bg-warning/15 text-amber-700 dark:text-warning',
  danger: 'bg-destructive/10 text-red-700 dark:text-destructive',
  info: 'bg-info/10 text-sky-700 dark:text-info',
};

const TONE_VALUE_STYLES: Record<StatTone, string> = {
  default: 'text-foreground',
  success: 'text-emerald-700 dark:text-success',
  warning: 'text-amber-700 dark:text-warning',
  danger: 'text-red-700 dark:text-destructive',
  info: 'text-sky-700 dark:text-info',
};

export function StatCard({
  label,
  value,
  helper,
  icon: Icon,
  tone = 'default',
  className,
}: StatCardProps) {
  return (
    <Card className={cn('h-full hover:shadow-orbit-md', className)}>
      <CardContent className="flex h-full flex-col p-4 sm:p-5">
        <div className="flex min-h-9 items-center justify-between gap-3">
          <p className="min-w-0 flex-1 truncate text-xs font-semibold uppercase tracking-wider leading-none text-muted-foreground">
            {label}
          </p>
          {Icon && (
            <span
              className={cn(
                'flex h-9 w-9 shrink-0 items-center justify-center rounded-control',
                TONE_ICON_STYLES[tone],
              )}
            >
              <Icon className="h-4 w-4" />
            </span>
          )}
        </div>
        <p
          className={cn(
            'mt-3 truncate font-display text-2xl font-bold leading-none tracking-tight tabular-nums sm:text-3xl',
            TONE_VALUE_STYLES[tone],
          )}
        >
          {value}
        </p>
        {helper && (
          <p className="mt-1 text-xs leading-normal text-muted-foreground">{helper}</p>
        )}
      </CardContent>
    </Card>
  );
}
