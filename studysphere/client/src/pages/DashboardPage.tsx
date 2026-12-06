import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  BookCheck,
  CalendarClock,
  CheckCircle2,
  Clock,
  Flame,
  GraduationCap,
  MapPin,
  Plus,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { SubjectDto } from '@shared/types/domain';
import { ApiClientError } from '../api/client';
import { dashboardKeys, getDashboardApi } from '../api/dashboard.api';
import { planKeys, updatePlanBlockStatusApi } from '../api/plans.api';
import { OnboardingWizard } from '../components/onboarding/OnboardingWizard';
import { LoadSampleDataAction } from '../components/onboarding/useSampleData';
import { ActiveTimerChip } from '../components/pomodoro/ActiveTimerChip';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { EmptyState } from '../components/ui/empty-state';
import { ErrorState } from '../components/ui/error-state';
import { PriorityBadge } from '../components/ui/priority-badge';
import { ProgressRing } from '../components/ui/progress-ring';
import { SectionCard } from '../components/ui/section-card';
import { SkeletonCard } from '../components/ui/skeleton-card';
import { StatCard } from '../components/ui/stat-card';
import { useToast } from '../components/ui/toast';
import { useAuth } from '../context/AuthContext';
import { getAttendanceRingTone } from '../lib/attendanceMath';
import { getExamCountdown } from '../lib/examCountdown';
import { isOnboardingLocallyDone } from '../lib/onboarding';
import { cn } from '../lib/utils';

function getGreetingByHour(timeZone: string): string {
  const hourStr = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: 'numeric',
    hourCycle: 'h23',
  }).format(new Date());
  const hour = Number(hourStr);
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 17) return 'Good afternoon';
  if (hour >= 17 && hour < 22) return 'Good evening';
  return 'Burning the midnight oil';
}

function getDeadlineUrgency(
  dueIso: string,
  isOverdue: boolean,
  timeZone: string,
): {
  label: string;
  badgeVariant: 'destructive' | 'warning' | 'info' | 'secondary';
  rowTone: string;
} {
  if (isOverdue) {
    return {
      label: 'Overdue',
      badgeVariant: 'destructive',
      rowTone: 'border-destructive/35 bg-destructive/5',
    };
  }
  const nowKey = new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date());
  const dueKey = new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date(dueIso));
  const [ny = 1970, nm = 1, nd = 1] = nowKey.split('-').map(Number);
  const [dy = 1970, dm = 1, dd = 1] = dueKey.split('-').map(Number);
  const diffDays = Math.round(
    (Date.UTC(dy, dm - 1, dd) - Date.UTC(ny, nm - 1, nd)) / 86_400_000,
  );

  if (diffDays <= 0) {
    return {
      label: 'Due today',
      badgeVariant: 'warning',
      rowTone: 'border-warning/40 bg-warning/5',
    };
  }
  if (diffDays === 1) {
    return {
      label: 'Tomorrow',
      badgeVariant: 'warning',
      rowTone: 'border-warning/30 bg-warning/5',
    };
  }
  if (diffDays <= 7) {
    return {
      label: `In ${diffDays}d`,
      badgeVariant: 'info',
      rowTone: 'border-info/25 bg-info/5',
    };
  }
  return { label: `In ${diffDays}d`, badgeVariant: 'secondary', rowTone: '' };
}

export function DashboardPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [onboardingDismissed, setOnboardingDismissed] = useState(false);

  const timeZone = user?.timezone || 'Asia/Kolkata';

  const dashboardQuery = useQuery({
    queryKey: dashboardKeys.all,
    queryFn: getDashboardApi,
  });

  const markBlockDoneMutation = useMutation({
    mutationFn: ({ planId, blockId }: { planId: string; blockId: string }) =>
      updatePlanBlockStatusApi(planId, blockId, 'done'),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      void queryClient.invalidateQueries({ queryKey: planKeys.today });
      void queryClient.invalidateQueries({ queryKey: ['sessions'] });
      toast({
        variant: 'success',
        title: 'Block completed',
        description: 'Focus time added to your weekly study tracker.',
      });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not complete block',
        description: err instanceof ApiClientError ? err.message : 'Please try again.',
      });
    },
  });

  const data = dashboardQuery.data;

  const subjectMap = useMemo(() => {
    const map = new Map<string, SubjectDto>();
    for (const s of data?.subjects ?? []) map.set(s.id, s);
    return map;
  }, [data?.subjects]);

  const greeting = getGreetingByHour(timeZone);
  const todayReadable = new Intl.DateTimeFormat('en-IN', {
    timeZone,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date());

  if (dashboardQuery.isLoading) {
    return (
      <div className="space-y-6">
        <SkeletonCard lines={2} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SkeletonCard lines={1} />
          <SkeletonCard lines={1} />
          <SkeletonCard lines={1} />
          <SkeletonCard lines={1} />
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <SkeletonCard lines={4} />
          <SkeletonCard lines={4} />
        </div>
      </div>
    );
  }

  if (dashboardQuery.isError || !data) {
    return (
      <ErrorState
        title="Could not load your dashboard"
        description="Make sure the backend server is running and try again."
        onRetry={() => void dashboardQuery.refetch()}
        retryLabel="Retry loading"
      />
    );
  }

  const shouldShowOnboarding =
    !onboardingDismissed &&
    data.subjects.length === 0 &&
    !user?.onboardingCompleted &&
    !isOnboardingLocallyDone(user?.id);

  if (shouldShowOnboarding) {
    return <OnboardingWizard onComplete={() => setOnboardingDismissed(true)} />;
  }

  const overdueCount = data.upcomingDeadlines.filter((a) => a.isOverdue).length;
  const nextExam = data.upcomingExams[0];
  const nextExamCountdown = nextExam ? getExamCountdown(nextExam.date, timeZone) : null;
  const planStudyBlocks = data.todayPlan?.blocks.filter((b) => b.type === 'study') ?? [];
  const planDoneCount = planStudyBlocks.filter((b) => b.status === 'done').length;
  const nextMoves = data.nextMoves ?? [];
  const urgentAlerts = data.urgentAlerts ?? [];

  return (
    <div className="space-y-6">
      {/* Compact Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="default" className="gap-1.5">
              <Sparkles className="h-3 w-3" />
              {todayReadable}
            </Badge>
            {user?.semester && <Badge variant="secondary">{user.semester}</Badge>}
            {data.hasSampleData && (
              <Link
                to="/profile"
                className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-xs font-semibold text-primary hover:bg-primary/15"
                title="Manage or clear sample data in Profile"
              >
                Sample data
              </Link>
            )}
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
            {greeting}, {user?.name?.split(' ')[0] || 'Student'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <ActiveTimerChip />
          <Link to="/plan">
            <Button variant="gradient">
              <Wand2 className="h-4 w-4" />
              {data.todayPlan
                ? `Today's Plan (${planDoneCount}/${planStudyBlocks.length})`
                : 'Plan My Day'}
            </Button>
          </Link>
          <Link to="/attendance">
            <Button variant="outline">
              <Plus className="h-4 w-4" />
              Mark Attendance
            </Button>
          </Link>
        </div>
      </div>

      {/* Urgent Alert Strip (rendered only when something is urgent) */}
      {urgentAlerts.length > 0 && (
        <div
          role="status"
          aria-label="Urgent alerts"
          className="rounded-card border border-destructive/35 bg-destructive/10 px-4 py-3 shadow-orbit-sm"
        >
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold text-red-700 dark:text-destructive">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>Needs attention today</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {urgentAlerts.map((alert) => (
                <Link
                  key={alert.id}
                  to={alert.linkTo}
                  className="inline-flex max-w-full items-center gap-1.5 rounded-control border border-destructive/25 bg-card/90 px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:border-destructive/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                >
                  <span className="truncate font-semibold text-red-700 dark:text-destructive">
                    {alert.title}
                  </span>
                  <span className="hidden truncate text-muted-foreground sm:inline">
                    · {alert.detail}
                  </span>
                  <ArrowRight className="h-3 w-3 shrink-0 text-muted-foreground" />
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Your Next Move (Most Prominent Focus Card) */}
      <Card className="relative overflow-hidden border-primary/25 bg-card shadow-orbit-md">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-14 -top-14 h-48 w-48 rounded-full border border-primary/15"
        />
        <CardContent className="relative space-y-4 p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                Today&apos;s Focus
              </p>
              <h2 className="font-display text-xl font-bold tracking-tight sm:text-2xl">
                Your Next Move
              </h2>
            </div>
            <Link
              to="/plan"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              Open Plan My Day
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {nextMoves.length === 0 ? (
            <EmptyState
              icon={Wand2}
              title={
                data.subjects.length === 0
                  ? 'Add your first subject to see your top priorities'
                  : 'All caught up — generate today’s plan to focus your study time'
              }
              action={
                data.subjects.length === 0 ? (
                  <Link to="/attendance">
                    <Button variant="gradient" size="sm">
                      <Plus className="h-4 w-4" />
                      Add your first subject
                    </Button>
                  </Link>
                ) : (
                  <Link to="/plan">
                    <Button variant="gradient" size="sm">
                      <Wand2 className="h-4 w-4" />
                      Generate today&apos;s plan
                    </Button>
                  </Link>
                )
              }
              secondaryAction={
                data.subjects.length === 0 ? <LoadSampleDataAction /> : undefined
              }
            />
          ) : (
            <ol className="space-y-2.5">
              {nextMoves.map((move, index) => {
                const actionTarget =
                  move.actionType === 'open_assignment'
                    ? '/assignments'
                    : move.actionType === 'open_attendance'
                      ? '/attendance'
                      : '/plan';
                const actionLabel =
                  move.actionType === 'open_assignment'
                    ? 'Open assignment'
                    : move.actionType === 'open_attendance'
                      ? 'View attendance'
                      : 'Start plan';

                return (
                  <li
                    key={move.id}
                    className="flex flex-col gap-3 rounded-card border bg-background/75 p-3.5 transition-colors hover:border-primary/40 sm:flex-row sm:items-center sm:justify-between sm:p-4"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary/10 font-display text-xs font-bold text-primary tabular-nums">
                        {index + 1}
                      </span>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <PriorityBadge priority={move.priority} />
                          <span className="inline-flex items-center gap-1.5 rounded-full border bg-card px-2 py-0.5 text-xs font-semibold text-foreground">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: move.subjectColor }}
                            />
                            {move.subjectCode}
                          </span>
                          <span className="text-xs font-medium text-muted-foreground">
                            {move.why}
                          </span>
                        </div>
                        <p className="truncate font-display text-sm font-semibold text-foreground sm:text-base">
                          {move.title}
                        </p>
                      </div>
                    </div>

                    <Link to={actionTarget} className="shrink-0 self-end sm:self-center">
                      <Button size="sm" variant={index === 0 ? 'gradient' : 'outline'}>
                        {actionLabel}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  </li>
                );
              })}
            </ol>
          )}
        </CardContent>
      </Card>

      {/* Stat Cards Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Overall Attendance"
          value={
            data.attendance.overall.totalHeld > 0
              ? `${data.attendance.overall.percentage}%`
              : '—'
          }
          helper={
            data.attendance.overall.subjectsBelowTarget > 0
              ? `${data.attendance.overall.subjectsBelowTarget} subject${
                  data.attendance.overall.subjectsBelowTarget === 1 ? '' : 's'
                } below target`
              : `${data.attendance.overall.attended}/${data.attendance.overall.totalHeld} classes attended`
          }
          icon={BookCheck}
          tone={data.attendance.overall.subjectsBelowTarget > 0 ? 'danger' : 'success'}
        />

        <StatCard
          label="Upcoming Deadlines"
          value={data.upcomingDeadlines.length}
          helper={
            overdueCount > 0
              ? `${overdueCount} overdue assignment${overdueCount === 1 ? '' : 's'}`
              : nextExamCountdown
                ? `${data.upcomingExams.length} upcoming exam${
                    data.upcomingExams.length === 1 ? '' : 's'
                  } · Next ${nextExamCountdown.label.toLowerCase()}`
                : '0 upcoming exams'
          }
          icon={AlertCircle}
          tone={overdueCount > 0 ? 'warning' : 'default'}
        />

        <StatCard
          label="Today's Classes"
          value={data.todayTimetable.length}
          helper={
            data.todayTimetable[0]
              ? `Next class at ${data.todayTimetable[0].startTime}`
              : 'No lectures scheduled today'
          }
          icon={CalendarClock}
          tone="info"
        />

        <StatCard
          label="Weekly Study Hours"
          value={`${data.weeklyTotalHours}h`}
          helper={`${data.todayLoggedHours}h today · Target ${user?.dailyStudyTargetHours ?? 4}h/day`}
          icon={Flame}
          tone="default"
        />
      </div>

      {/* Attendance Rings Row */}
      <SectionCard
        title="Subject Attendance Orbit"
        description="Color-coded against your target percentage per subject."
        action={
          <Link to="/attendance" className="text-xs font-semibold text-primary hover:underline">
            Manage attendance →
          </Link>
        }
      >
        {data.attendance.subjects.length === 0 ? (
          <EmptyState
            icon={GraduationCap}
            title="Track attendance across your subjects."
            action={
              <Link to="/attendance">
                <Button size="sm">Add your first subject</Button>
              </Link>
            }
            secondaryAction={<LoadSampleDataAction />}
          />
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {data.attendance.subjects.map((item) => {
              const tone = getAttendanceRingTone(item);
              return (
                <Link
                  key={item.subjectId}
                  to="/attendance"
                  className="group flex flex-col items-center rounded-card border bg-background/60 p-4 text-center transition-all duration-200 hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-orbit-sm"
                >
                  <ProgressRing
                    value={item.totalHeld === 0 ? 0 : item.percentage}
                    tone={tone}
                    label={item.totalHeld === 0 ? '—' : `${Math.round(item.percentage)}%`}
                    sublabel={item.subjectCode}
                  />
                  <p className="mt-3 line-clamp-1 text-sm font-semibold text-foreground">
                    {item.subjectName}
                  </p>
                  <p
                    className={cn(
                      'mt-1 text-xs font-medium tabular-nums',
                      item.totalHeld === 0
                        ? 'text-muted-foreground'
                        : tone === 'danger'
                          ? 'text-red-700 dark:text-destructive'
                          : tone === 'warning'
                            ? 'text-amber-800 dark:text-warning'
                            : 'text-emerald-700 dark:text-success',
                    )}
                  >
                    {item.totalHeld === 0
                      ? 'No logs yet'
                      : item.isBelowTarget
                        ? item.classesMustAttend === -1
                          ? '100% unreachable'
                          : `Attend next ${item.classesMustAttend}`
                        : `Can miss ${item.classesCanMiss}`}
                  </p>
                </Link>
              );
            })}
          </div>
        )}
      </SectionCard>

      {/* Main Analytics + Today's Plan */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <SectionCard
          title="Weekly Study Hours"
          description={`Total ${data.weeklyTotalHours}h focused over the last 7 days`}
          action={
            <Link
              to="/productivity"
              className="text-xs font-semibold text-primary hover:underline"
            >
              Productivity →
            </Link>
          }
          className="lg:col-span-7"
        >
          <div
            className="h-64 w-full"
            role="img"
            aria-label={`Weekly study hours bar chart totaling ${data.weeklyTotalHours} hours over the past 7 days`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.weeklyStudyHours}
                margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="orbitBarGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#14B8A6" />
                    <stop offset="100%" stopColor="#4F46E5" />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="rgb(var(--orbit-border))"
                />
                <XAxis
                  dataKey="label"
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 12, fill: 'rgb(var(--orbit-muted))' }}
                />
                <YAxis
                  tickLine={false}
                  axisLine={false}
                  tick={{ fontSize: 12, fill: 'rgb(var(--orbit-muted))' }}
                  domain={[0, (dataMax: number) => Math.max(2, Math.ceil(dataMax))]}
                  unit="h"
                />
                <Tooltip
                  cursor={{ fill: 'rgb(var(--orbit-muted-surface) / 0.6)' }}
                  contentStyle={{
                    backgroundColor: 'rgb(var(--orbit-surface))',
                    borderColor: 'rgb(var(--orbit-border))',
                    borderRadius: '12px',
                    color: 'rgb(var(--orbit-text))',
                    fontSize: '12px',
                    boxShadow: 'var(--orbit-shadow-sm)',
                  }}
                  formatter={(value) => [`${String(value ?? 0)} hrs`, 'Focused']}
                />
                <Bar
                  dataKey="hours"
                  fill="url(#orbitBarGrad)"
                  radius={[8, 8, 0, 0]}
                  maxBarSize={42}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="sr-only">
            {data.weeklyStudyHours.map((d) => `${d.label}: ${d.hours} hours`).join(', ')}
          </p>
        </SectionCard>

        <SectionCard
          title="Today's Study Plan"
          description={
            data.todayPlan
              ? `${planDoneCount}/${planStudyBlocks.length} study blocks completed`
              : 'Not generated yet today'
          }
          action={
            <Link to="/plan" className="text-xs font-semibold text-primary hover:underline">
              Open planner →
            </Link>
          }
          className="lg:col-span-5"
        >
          {!data.todayPlan || planStudyBlocks.length === 0 ? (
            <EmptyState
              icon={Wand2}
              title="Build today’s focus schedule in one click."
              action={
                <Link to="/plan">
                  <Button variant="gradient" size="sm">
                    <Wand2 className="h-3.5 w-3.5" />
                    Generate today&apos;s plan
                  </Button>
                </Link>
              }
            />
          ) : (
            <div className="space-y-2.5">
              {planStudyBlocks.slice(0, 4).map((block) => {
                const isDone = block.status === 'done';
                const subj = block.subjectId ? subjectMap.get(block.subjectId) : undefined;
                return (
                  <div
                    key={block.blockId}
                    className={cn(
                      'flex items-center justify-between gap-3 rounded-control border bg-background/60 p-3 transition-colors',
                      isDone && 'border-success/35 bg-success/5',
                    )}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        {subj && (
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: subj.color }}
                          />
                        )}
                        <span className="font-mono text-[11px] tabular-nums text-muted-foreground">
                          {block.startTime}–{block.endTime} · {block.durationMinutes}m
                        </span>
                      </div>
                      <p
                        className={cn(
                          'mt-0.5 truncate text-sm font-medium',
                          isDone && 'line-through text-muted-foreground',
                        )}
                      >
                        {block.title}
                      </p>
                    </div>

                    {isDone ? (
                      <Badge variant="success">Done</Badge>
                    ) : (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={markBlockDoneMutation.isPending}
                        onClick={() =>
                          markBlockDoneMutation.mutate({
                            planId: data.todayPlan!.id,
                            blockId: block.blockId,
                          })
                        }
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Done
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </SectionCard>
      </div>

      {/* Upcoming Deadlines & Today's Timetable */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <SectionCard
          title="Upcoming Deadlines"
          description="Color-coded by urgency across your semester coursework."
          action={
            <Link
              to="/assignments"
              className="text-xs font-semibold text-primary hover:underline"
            >
              All assignments →
            </Link>
          }
          className="lg:col-span-7"
        >
          {data.upcomingDeadlines.length === 0 ? (
            <EmptyState
              icon={CheckCircle2}
              title="No pending deadlines right now."
              action={
                <Link to="/assignments">
                  <Button variant="outline" size="sm">
                    Add an assignment
                  </Button>
                </Link>
              }
            />
          ) : (
            <div className="space-y-2.5">
              {data.upcomingDeadlines.map((asg) => {
                const subj = subjectMap.get(asg.subjectId);
                const urgency = getDeadlineUrgency(asg.dueDate, asg.isOverdue, timeZone);
                const formatted = new Intl.DateTimeFormat('en-IN', {
                  timeZone,
                  month: 'short',
                  day: 'numeric',
                }).format(new Date(asg.dueDate));

                return (
                  <div
                    key={asg.id}
                    className={cn(
                      'flex flex-wrap items-center justify-between gap-3 rounded-control border bg-background/60 p-3.5',
                      urgency.rowTone,
                    )}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {subj && (
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: subj.color }}
                          />
                        )}
                        <span className="text-xs font-semibold text-muted-foreground">
                          {subj?.code ?? 'Course'}
                        </span>
                        <PriorityBadge priority={asg.priority} overdue={asg.isOverdue} />
                      </div>
                      <p className="truncate text-sm font-semibold">{asg.title}</p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <Badge variant={urgency.badgeVariant}>{urgency.label}</Badge>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {formatted}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </SectionCard>

        <SectionCard
          title="Today's Timetable"
          description="Classes scheduled for today in your timezone."
          action={
            <Link to="/timetable" className="text-xs font-semibold text-primary hover:underline">
              Full week →
            </Link>
          }
          className="lg:col-span-5"
        >
          {data.todayTimetable.length === 0 ? (
            <EmptyState
              icon={CalendarClock}
              title="No classes scheduled for today."
              action={
                <Link to="/timetable">
                  <Button variant="outline" size="sm">
                    Add a class
                  </Button>
                </Link>
              }
            />
          ) : (
            <div className="space-y-2.5">
              {data.todayTimetable.map((slot) => {
                const subj = subjectMap.get(slot.subjectId);
                return (
                  <div
                    key={slot.id}
                    className="flex items-center justify-between gap-3 rounded-control border bg-background/60 p-3.5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className="h-9 w-1.5 shrink-0 rounded-full"
                        style={{ backgroundColor: subj?.color ?? '#4F46E5' }}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">
                          {subj ? `${subj.code} · ${subj.name}` : 'Lecture'}
                        </p>
                        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                          <MapPin className="h-3 w-3" />
                          <span className="capitalize">{slot.type ?? 'lecture'}</span>
                          <span>·</span>
                          <span>{slot.room || 'Campus'}</span>
                        </p>
                      </div>
                    </div>

                    <div className="shrink-0 text-right font-mono text-xs tabular-nums">
                      <p className="flex items-center justify-end gap-1 font-semibold text-foreground">
                        <Clock className="h-3 w-3 text-primary" />
                        {slot.startTime}
                      </p>
                      <p className="text-[11px] text-muted-foreground">to {slot.endTime}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </SectionCard>
      </div>

      {/* Upcoming Exams Countdown */}
      <SectionCard
        title={`Upcoming Exams (${data.upcomingExams.length})`}
        description="Upcoming quizzes, midsems, and endsems with live day countdowns."
        action={
          <Link to="/timetable" className="text-xs font-semibold text-primary hover:underline">
            Manage exams →
          </Link>
        }
      >
        {data.upcomingExams.length === 0 ? (
          <EmptyState
            icon={GraduationCap}
            title="Track upcoming exam dates and countdowns."
            action={
              <Link to="/timetable">
                <Button variant="outline" size="sm">
                  Add an exam
                </Button>
              </Link>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            {data.upcomingExams.map((exam) => {
              const subj = subjectMap.get(exam.subjectId);
              const countdown = getExamCountdown(exam.date, timeZone);
              const formattedDate = new Intl.DateTimeFormat('en-IN', {
                timeZone,
                month: 'short',
                day: 'numeric',
                ...(exam.startTime ? {} : { hour: '2-digit', minute: '2-digit' }),
              }).format(new Date(exam.date));

              return (
                <Link
                  key={exam.id}
                  to="/timetable"
                  className="flex flex-col justify-between gap-3 rounded-control border bg-background/60 p-4 transition-all duration-150 hover:border-primary/40 hover:shadow-orbit-sm"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex min-w-0 items-center gap-1.5 truncate text-xs font-semibold text-muted-foreground">
                        {subj && (
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: subj.color }}
                          />
                        )}
                        <span className="truncate">{subj?.code ?? 'Course'}</span>
                      </span>
                      <Badge variant={countdown.variant} className="shrink-0 tabular-nums">
                        {countdown.label}
                      </Badge>
                    </div>
                    <p className="line-clamp-1 text-sm font-semibold text-foreground">
                      {exam.title}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground tabular-nums">
                    <span>
                      {formattedDate}
                      {exam.startTime ? ` · ${exam.startTime}` : ''}
                    </span>
                    <Badge variant="secondary" className="uppercase">
                      {exam.type}
                    </Badge>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </SectionCard>
    </div>
  );
}
