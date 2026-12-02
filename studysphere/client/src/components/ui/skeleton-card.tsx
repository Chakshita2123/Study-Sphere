import { cn } from '../../lib/utils';

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('animate-pulse rounded-control bg-muted', className)} />;
}

export function SkeletonCard({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div
      className={cn(
        'space-y-3.5 rounded-card border bg-card p-5 shadow-orbit-sm sm:p-6',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-6 w-12 rounded-full" />
      </div>
      <Skeleton className="h-7 w-1/2" />
      {Array.from({ length: lines }).map((_, idx) => (
        <Skeleton
          key={idx}
          className={cn('h-3.5', idx === lines - 1 ? 'w-3/4' : 'w-full')}
        />
      ))}
    </div>
  );
}
