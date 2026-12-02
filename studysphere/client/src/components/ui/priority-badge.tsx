import type { AssignmentPriority } from '@shared/types/domain';
import { cn } from '../../lib/utils';
import { Badge } from './badge';

interface PriorityBadgeProps {
  priority: AssignmentPriority;
  overdue?: boolean;
  className?: string;
}

const PRIORITY_STYLES: Record<
  AssignmentPriority,
  { variant: 'destructive' | 'warning' | 'secondary'; dot: string; label: string }
> = {
  high: { variant: 'destructive', dot: 'bg-destructive', label: 'High' },
  medium: { variant: 'warning', dot: 'bg-warning', label: 'Medium' },
  low: { variant: 'secondary', dot: 'bg-muted-foreground', label: 'Low' },
};

export function PriorityBadge({ priority, overdue, className }: PriorityBadgeProps) {
  if (overdue) {
    return (
      <Badge variant="destructive" className={cn('gap-1.5', className)}>
        <span className="h-1.5 w-1.5 rounded-full bg-destructive" />
        Overdue
      </Badge>
    );
  }

  const cfg = PRIORITY_STYLES[priority];
  return (
    <Badge variant={cfg.variant} className={cn('gap-1.5', className)}>
      <span className={cn('h-1.5 w-1.5 rounded-full', cfg.dot)} />
      {cfg.label}
    </Badge>
  );
}
