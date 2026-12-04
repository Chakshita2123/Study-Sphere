import { useState } from 'react';
import {
  AlertCircle,
  BookCheck,
  CalendarClock,
  Flame,
  GraduationCap,
  Moon,
  Plus,
  Sparkles,
  Sun,
  Wand2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { ConfirmDialog } from '../components/ui/confirm-dialog';
import { SideSheet } from '../components/ui/dialog';
import { EmptyState } from '../components/ui/empty-state';
import { ErrorState } from '../components/ui/error-state';
import { Input, Label, Select, Textarea } from '../components/ui/input';
import { PageHeader } from '../components/ui/page-header';
import { PriorityBadge } from '../components/ui/priority-badge';
import { ProgressRing } from '../components/ui/progress-ring';
import { SectionCard } from '../components/ui/section-card';
import { SkeletonCard } from '../components/ui/skeleton-card';
import { StatCard } from '../components/ui/stat-card';
import { useToast } from '../components/ui/toast';
import { useTheme } from '../context/ThemeContext';

const COLOR_SWATCHES = [
  { name: 'Background', light: '#FAF8F4', dark: '#0E1224', className: 'bg-background border' },
  { name: 'Surface', light: '#FFFFFF', dark: '#161B33', className: 'bg-card border' },
  { name: 'Text Primary', light: '#14182B', dark: '#EDEFF7', className: 'bg-foreground' },
  { name: 'Muted Text', light: '#6B7084', dark: '#9AA0BA', className: 'bg-muted-foreground' },
  { name: 'Border', light: '#E8E4DC', dark: '#262C4A', className: 'bg-border' },
  { name: 'Success', light: '#16A34A', dark: '#22C55E', className: 'bg-success' },
  { name: 'Warning', light: '#F59E0B', dark: '#FBBF24', className: 'bg-warning' },
  { name: 'Danger', light: '#DC2626', dark: '#F87171', className: 'bg-destructive' },
  { name: 'Info', light: '#0EA5E9', dark: '#38BDF8', className: 'bg-info' },
];

export function StyleGuidePage() {
  const { theme, toggleTheme } = useTheme();
  const { toast } = useToast();
  const [ringValue, setRingValue] = useState(78);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Top Preview Bar */}
      <div className="sticky top-0 z-30 border-b bg-card/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-orbit-gradient text-white shadow-orbit-sm">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="truncate font-display text-base font-bold leading-none">
                StudySphere · <span className="text-orbit-gradient">Orbit</span>
              </p>
              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                Design System &amp; Component Preview
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <Link to="/dashboard">
              <Button variant="outline" size="sm">
                Open App
              </Button>
            </Link>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
            >
              {theme === 'dark' ? (
                <>
                  <Sun className="h-4 w-4 text-warning" />
                  <span className="hidden sm:inline">Light mode</span>
                </>
              ) : (
                <>
                  <Moon className="h-4 w-4 text-primary" />
                  <span className="hidden sm:inline">Dark mode</span>
                </>
              )}
            </Button>
          </div>
        </div>
      </div>

      <main className="mx-auto max-w-[1200px] space-y-10 px-4 py-8 sm:px-6">
        <PageHeader
          eyebrow="Orbit Design Direction"
          title="Calm. Focused. Warm."
          description="Your day orbits around what matters most right now — built on warm paper light surfaces, deep indigo-slate dark surfaces, and a restrained teal-to-indigo gradient."
          actions={
            <>
              <Button
                variant="outline"
                onClick={() =>
                  toast({
                    variant: 'success',
                    title: 'Orbit toast active',
                    description: 'Attendance marked Present for CS301 Operating Systems.',
                  })
                }
              >
                Trigger Toast
              </Button>
              <Button variant="gradient" onClick={() => setSheetOpen(true)}>
                <Wand2 className="h-4 w-4" />
                Open Side Sheet
              </Button>
            </>
          }
        />

        {/* 1. Colors & Brand Gradient */}
        <SectionCard
          title="Color Tokens & Brand Gradient"
          description="Exact light (#FAF8F4) and dark (#0E1224) Orbit palette with semantic statuses."
        >
          <div className="space-y-5">
            <div className="flex flex-col gap-3 rounded-card bg-orbit-gradient p-5 text-white shadow-orbit-md sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-white/80">
                  Brand Gradient (Used Sparingly)
                </p>
                <p className="mt-1 font-display text-xl font-bold">
                  Teal #14B8A6 → Indigo #4F46E5
                </p>
                <p className="mt-0.5 text-xs text-white/85">
                  Reserved for the StudySphere mark, primary Plan My Day CTA, and hero progress
                  rings.
                </p>
              </div>
              <Badge className="w-fit border-white/25 bg-white/15 text-white">
                Logo · Primary CTA · Rings
              </Badge>
            </div>

            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
              {COLOR_SWATCHES.map((swatch) => (
                <div
                  key={swatch.name}
                  className="rounded-control border bg-background/60 p-3 space-y-2"
                >
                  <div className={`h-10 w-full rounded-sm ${swatch.className}`} />
                  <div>
                    <p className="text-xs font-semibold">{swatch.name}</p>
                    <p className="font-mono text-[11px] text-muted-foreground">
                      {theme === 'dark' ? swatch.dark : swatch.light}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </SectionCard>

        {/* 2. Typography */}
        <SectionCard
          title="Typography & Tabular Numerals"
          description="Bricolage Grotesque for expressive headings paired with Inter and tabular-nums for aligned metrics."
        >
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Headings — Bricolage Grotesque
              </p>
              <h1 className="font-display text-3xl font-bold">
                Good evening, Aarav
              </h1>
              <h2 className="font-display text-2xl font-semibold">
                Plan My Day · Hybrid Scheduler
              </h2>
              <h3 className="font-display text-lg font-semibold">
                Database Management Systems (CS302)
              </h3>
              <p className="text-sm text-muted-foreground">
                Body — Inter: Attend the next 3 classes of Operating Systems to recover your 75%
                target before midsem week.
              </p>
            </div>

            <div className="rounded-card border bg-background/70 p-4 space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Tabular Numerals (tabular-nums)
              </p>
              <div className="space-y-1.5 font-sans text-sm tabular-nums">
                <div className="flex justify-between">
                  <span>CS301 Operating Systems</span>
                  <span className="font-semibold">66.7% (8/12)</span>
                </div>
                <div className="flex justify-between">
                  <span>CS302 Database Systems</span>
                  <span className="font-semibold">85.7% (12/14)</span>
                </div>
                <div className="flex justify-between">
                  <span>MA301 Mathematics-III</span>
                  <span className="font-semibold">75.0% (9/12)</span>
                </div>
              </div>
            </div>
          </div>
        </SectionCard>

        {/* 3. StatCards & ProgressRings */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <h2 className="font-display text-lg font-semibold">StatCards</h2>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <StatCard
                label="Overall Attendance"
                value="81.4%"
                helper="49 of 60 classes attended"
                icon={BookCheck}
                tone="success"
              />
              <StatCard
                label="Open Deadlines"
                value={4}
                helper="1 overdue · 1 due tomorrow"
                icon={AlertCircle}
                tone="warning"
              />
              <StatCard
                label="Today's Classes"
                value={3}
                helper="Next: CS301 at 10:15 AM"
                icon={CalendarClock}
                tone="info"
              />
              <StatCard
                label="Study Streak"
                value="6 days"
                helper="14.5 hrs logged this week"
                icon={Flame}
                tone="default"
              />
            </div>
          </div>

          <SectionCard
            title="ProgressRings"
            description="Animated SVG rings with gradient & semantic strokes."
            className="lg:col-span-5"
          >
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-around gap-4">
                <ProgressRing value={ringValue} tone="brand" sublabel="Orbit" />
                <ProgressRing value={86} tone="success" sublabel="Safe" />
                <ProgressRing value={74} tone="warning" sublabel="Edge" />
                <ProgressRing value={62} tone="danger" sublabel="Risk" />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Interactive Ring Preview</span>
                  <span className="font-semibold tabular-nums">{ringValue}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={ringValue}
                  onChange={(e) => setRingValue(Number(e.target.value))}
                  aria-label="Preview progress ring value"
                  className="w-full accent-primary"
                />
              </div>
            </div>
          </SectionCard>
        </div>

        {/* 4. Buttons, Badges & Form Controls */}
        <SectionCard
          title="Buttons, Badges & Form Controls"
          description="12px radius on controls, full-round chips, visible focus rings."
        >
          <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
            <div className="space-y-5">
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Toast Feedback &amp; Buttons
                </p>
                <div className="flex flex-wrap gap-2.5">
                  <Button variant="gradient">
                    <Wand2 className="h-4 w-4" />
                    Plan My Day
                  </Button>
                  <Button>Primary</Button>
                  <Button variant="secondary">Secondary</Button>
                  <Button variant="outline">Outline</Button>
                  <Button variant="ghost">Ghost</Button>
                  <Button variant="destructive">Delete</Button>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      toast({
                        variant: 'success',
                        title: 'Assignment saved',
                        description: 'B+ Tree Indexing Lab added to CS302.',
                      })
                    }
                  >
                    Success Toast
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      toast({
                        variant: 'info',
                        title: 'Deterministic fallback active',
                        description: 'Schedule built using local priority scoring.',
                      })
                    }
                  >
                    Info Toast
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      toast({
                        variant: 'error',
                        title: 'Could not sync attendance',
                        description: 'Check server connection and retry.',
                      })
                    }
                  >
                    Error Toast
                  </Button>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Priority &amp; Semantic Badges
                </p>
                <div className="flex flex-wrap gap-2">
                  <PriorityBadge priority="high" />
                  <PriorityBadge priority="medium" />
                  <PriorityBadge priority="low" />
                  <PriorityBadge priority="high" overdue />
                  <Badge variant="brand">AI Refined</Badge>
                  <Badge variant="success">Can miss 3</Badge>
                  <Badge variant="info">Midsem in 5d</Badge>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div>
                <Label htmlFor="sg-input">Assignment Title</Label>
                <Input id="sg-input" placeholder="e.g., B+ Tree Indexing Lab" />
              </div>
              <div>
                <Label htmlFor="sg-input-err">Inline Validation Error State</Label>
                <Input
                  id="sg-input-err"
                  defaultValue=""
                  placeholder="Required field"
                  aria-invalid="true"
                  aria-describedby="sg-input-err-msg"
                  className="border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20"
                />
                <p id="sg-input-err-msg" className="mt-1 text-xs text-red-700 dark:text-destructive">
                  Enter an assignment title (minimum 3 characters).
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="sg-select">Subject</Label>
                  <Select id="sg-select">
                    <option>CS302 — DBMS</option>
                    <option>CS301 — Operating Systems</option>
                    <option>MA301 — Mathematics-III</option>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="sg-hours">Est. Hours</Label>
                  <Input id="sg-hours" type="number" defaultValue={2} />
                </div>
              </div>
              <div>
                <Label htmlFor="sg-note">Planner Note</Label>
                <Textarea
                  id="sg-note"
                  placeholder="I'm tired today — start with lighter review..."
                  className="min-h-[72px]"
                />
              </div>
            </div>
          </div>
        </SectionCard>

        {/* 5. Radii & Shadows */}
        <SectionCard
          title="Radii & Soft Layered Shadows"
          description="16px cards, 12px controls, full-round chips/rings, and low-opacity Orbit elevation."
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-card border bg-card p-4 shadow-orbit-sm">
              <p className="text-xs font-semibold">Card Radius · 16px</p>
              <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                rounded-card · shadow-orbit-sm
              </p>
            </div>
            <div className="rounded-card border bg-card p-4 shadow-orbit-md">
              <p className="text-xs font-semibold">Elevated Card · 16px</p>
              <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                rounded-card · shadow-orbit-md
              </p>
            </div>
            <div className="rounded-control border bg-background/80 p-4 shadow-orbit-sm">
              <p className="text-xs font-semibold">Control Radius · 12px</p>
              <p className="mt-1 font-mono text-[11px] text-muted-foreground">
                rounded-control (inputs, buttons)
              </p>
            </div>
            <div className="flex items-center justify-between rounded-full border bg-background/80 px-5 py-3 shadow-orbit-sm">
              <div>
                <p className="text-xs font-semibold">Full Round</p>
                <p className="font-mono text-[11px] text-muted-foreground">chips &amp; rings</p>
              </div>
              <span className="h-3 w-3 rounded-full bg-orbit-gradient" />
            </div>
          </div>
        </SectionCard>

        {/* 6. Skeletons, EmptyState, ErrorState & ConfirmDialog */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold">SkeletonCard</h2>
              <Button size="sm" variant="destructive" onClick={() => setConfirmOpen(true)}>
                ConfirmDialog
              </Button>
            </div>
            <SkeletonCard lines={3} />
          </div>

          <div className="space-y-4">
            <h2 className="font-display text-lg font-semibold">EmptyState</h2>
            <EmptyState
              icon={Sparkles}
              title="No classes scheduled today"
              description="Add your semester timetable once and StudySphere highlights today's lectures automatically."
              action={
                <Button size="sm">
                  <Plus className="h-4 w-4" />
                  Add Class Slot
                </Button>
              }
            />
          </div>

          <div className="space-y-4">
            <h2 className="font-display text-lg font-semibold">ErrorState</h2>
            <ErrorState
              title="Could not sync timetable"
              description="The campus API timed out. Retry to fetch your latest slots."
              onRetry={() =>
                toast({
                  variant: 'info',
                  title: 'Retrying request...',
                  description: 'Triggered from ErrorState retry callback.',
                })
              }
            />
          </div>
        </div>
      </main>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          toast({ variant: 'info', title: 'Confirmed action' });
        }}
        title="Delete Operating Systems?"
        description="This removes the subject along with its attendance logs, assignments, and scheduled exams."
        confirmLabel="Delete Subject"
      />

      <SideSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        title="Orbit SideSheet Preview"
        description="Used for creating and editing assignments without losing list context."
      >
        <div className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Side sheets slide cleanly over the workspace on desktop and full-width on mobile,
            preserving scroll position and filters underneath.
          </p>
          <Button className="w-full" onClick={() => setSheetOpen(false)}>
            Got it
          </Button>
        </div>
      </SideSheet>
    </div>
  );
}
