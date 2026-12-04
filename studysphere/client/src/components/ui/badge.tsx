import type { HTMLAttributes } from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '../../lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors duration-150',
  {
    variants: {
      variant: {
        default: 'border-primary/20 bg-primary/10 text-primary',
        brand: 'border-transparent bg-orbit-gradient text-white',
        secondary: 'border-transparent bg-secondary text-muted-foreground',
        success: 'border-success/25 bg-success/10 text-emerald-700 dark:text-success',
        warning: 'border-warning/30 bg-warning/15 text-amber-800 dark:text-warning',
        destructive: 'border-destructive/25 bg-destructive/10 text-red-700 dark:text-destructive',
        info: 'border-info/25 bg-info/10 text-sky-700 dark:text-info',
        outline: 'border-border bg-card text-foreground',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
