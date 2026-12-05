import { useEffect, useId, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '../../lib/utils';
import { Button } from './button';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
}

export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  className,
}: DialogProps) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/35 p-4 backdrop-blur-sm transition-opacity duration-200 dark:bg-black/60"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={onClose}
    >
      <div
        className={cn(
          'max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-card border bg-card p-4 text-card-foreground shadow-orbit-md transition-transform duration-200 ease-orbit sm:p-6',
          className,
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 sm:mb-5">
          <div className="flex items-center justify-between gap-4">
            <h2 id={titleId} className="min-w-0 font-display text-lg font-semibold tracking-tight">
              {title}
            </h2>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onClose}
              aria-label="Close dialog"
              className="shrink-0"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
          {description && (
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}

export function SideSheet({
  open,
  onClose,
  title,
  description,
  children,
  className,
}: DialogProps) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-foreground/35 backdrop-blur-sm transition-opacity duration-200 dark:bg-black/60"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={onClose}
    >
      <div
        className={cn(
          'flex h-full w-full max-w-md flex-col overflow-y-auto border-l bg-card p-4 text-card-foreground shadow-orbit-md transition-transform duration-200 ease-orbit sm:p-6',
          className,
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 border-b pb-4 sm:mb-5">
          <div className="flex items-center justify-between gap-4">
            <h2 id={titleId} className="min-w-0 font-display text-lg font-semibold tracking-tight">
              {title}
            </h2>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onClose}
              aria-label="Close sheet"
              className="shrink-0"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
          {description && (
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{description}</p>
          )}
        </div>
        <div className="flex-1">{children}</div>
      </div>
    </div>
  );
}
