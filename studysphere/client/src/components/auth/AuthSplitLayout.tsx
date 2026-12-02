import type { ReactNode } from 'react';
import { BookCheck, CalendarClock, GraduationCap, Moon, Sun, Wand2 } from 'lucide-react';
import { Button } from '../ui/button';
import { useTheme } from '../../context/ThemeContext';

interface AuthSplitLayoutProps {
  title: string;
  subtitle: string;
  children: ReactNode;
}

const HIGHLIGHTS = [
  {
    icon: Wand2,
    title: 'Hybrid AI Day Planner',
    detail: 'Scores deadlines, exams, and low attendance into focused study blocks.',
  },
  {
    icon: BookCheck,
    title: '75% Attendance Guardrails',
    detail: 'Know exactly how many classes you can miss or must attend per subject.',
  },
  {
    icon: CalendarClock,
    title: 'One Academic Orbit',
    detail: 'Timetable, assignments, study streaks, and AI revision in one calm workspace.',
  },
];

export function AuthSplitLayout({ title, subtitle, children }: AuthSplitLayoutProps) {
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="grid min-h-screen grid-cols-1 bg-background text-foreground lg:grid-cols-12">
      {/* Left Brand Panel (Desktop) */}
      <aside className="relative hidden overflow-hidden border-r bg-card p-10 lg:col-span-5 lg:flex lg:flex-col lg:justify-between xl:p-12">
        {/* Subtle orbital ring decoration */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full border border-primary/15"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 -right-28 h-96 w-96 rounded-full border border-teal-brand/20"
        />

        <div className="relative flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-control bg-orbit-gradient text-white shadow-orbit-sm">
            <GraduationCap className="h-6 w-6" />
          </div>
          <div>
            <p className="font-display text-xl font-bold tracking-tight">StudySphere</p>
            <p className="text-xs font-medium text-muted-foreground">Orbit Edition</p>
          </div>
        </div>

        <div className="relative my-auto space-y-8 py-8">
          <div className="space-y-3">
            <span className="inline-flex items-center rounded-full border border-primary/20 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">
              Academic Productivity OS
            </span>
            <h2 className="font-display text-3xl font-bold leading-tight tracking-tight xl:text-4xl">
              One Campus.{' '}
              <span className="text-orbit-gradient">One Dashboard.</span>{' '}
              One Smarter Student Life.
            </h2>
            <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
              Keep your semester organized around what matters today — without juggling five
              disconnected trackers.
            </p>
          </div>

          <div className="space-y-3.5">
            {HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex items-start gap-3.5 rounded-card border bg-background/70 p-4 shadow-orbit-sm"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-primary/10 text-primary">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="font-display text-sm font-semibold">{item.title}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                      {item.detail}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <p className="relative text-xs text-muted-foreground">
          Built for college workflows · Timezone-aware deadlines &amp; attendance math
        </p>
      </aside>

      {/* Right Form Panel */}
      <main className="flex flex-col justify-between px-4 py-6 sm:px-8 lg:col-span-7 lg:px-12">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5 lg:hidden">
            <div className="flex h-9 w-9 items-center justify-center rounded-control bg-orbit-gradient text-white shadow-orbit-sm">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <p className="font-display text-base font-bold leading-none">StudySphere</p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                One Campus. One Dashboard.
              </p>
            </div>
          </div>

          <div className="ml-auto">
            <Button
              type="button"
              variant="outline"
              size="icon"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4 text-warning" />
              ) : (
                <Moon className="h-4 w-4 text-primary" />
              )}
            </Button>
          </div>
        </div>

        <div className="mx-auto my-auto w-full max-w-md py-8">
          <div className="mb-6 space-y-1.5">
            <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
              {title}
            </h1>
            <p className="text-sm text-muted-foreground">{subtitle}</p>
          </div>

          <div className="rounded-card border bg-card p-6 shadow-orbit-md sm:p-7">
            {children}
          </div>
        </div>

        <p className="text-center text-xs text-muted-foreground lg:hidden">
          One Campus. One Dashboard. One Smarter Student Life.
        </p>
      </main>
    </div>
  );
}
