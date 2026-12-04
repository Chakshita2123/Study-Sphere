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
    <Card className={cn('hover:shadow-orbit-md', className)}>
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {label}
          </p>
          {Icon && (
            <span
              className={cn(
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-control',
                TONE_ICON_STYLES[tone],
              )}
            >
              <Icon className="h-4 w-4" />
            </span>
          )}
        </div>
        <p
          className={cn(
            'mt-2.5 font-display text-3xl font-bold tracking-tight tabular-nums',
            TONE_VALUE_STYLES[tone],
          )}
        >
          {value}
        </p>
        {helper && <p className="mt-1 text-xs text-muted-foreground">{helper}</p>}
      </CardContent>
    </Card>
  );
}
