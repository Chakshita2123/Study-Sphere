import type { ReactNode } from 'react';
import { cn } from '../../lib/utils';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './card';

interface SectionCardProps {
  title: string;
  description?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  contentClassName?: string;
}

export function SectionCard({
  title,
  description,
  action,
  children,
  className,
  contentClassName,
}: SectionCardProps) {
  return (
    <Card className={cn('flex flex-col', className)}>
      <CardHeader className="space-y-0 p-4 pb-0 sm:p-6 sm:pb-0">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <CardTitle className="min-w-0">{title}</CardTitle>
          {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
        </div>
        {description && <CardDescription className="mt-1.5">{description}</CardDescription>}
      </CardHeader>
      <CardContent className={cn('flex-1 p-4 sm:p-6 sm:pt-5', contentClassName)}>
        {children}
      </CardContent>
    </Card>
  );
}
