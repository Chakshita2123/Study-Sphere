import { useEffect, useMemo, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BarChart3,
  CalendarCheck2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  Loader2,
  Plus,
  Sparkles,
  Sunrise,
  Timer,
  Trash2,
  Trophy,
  Wand2,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { z } from 'zod';
import type { StudySessionDto, SubjectDto } from '@shared/types/domain';
import { ApiClientError } from '../api/client';
import { dashboardKeys } from '../api/dashboard.api';
import {
  createSessionApi,
  deleteSessionApi,
  getSessionAnalyticsApi,
  listSessionsApi,
  sessionKeys,
} from '../api/sessions.api';
import { listSubjectsApi, subjectKeys } from '../api/subjects.api';
import { LoadSampleDataAction } from '../components/onboarding/useSampleData';
import { FocusTimerCard } from '../components/pomodoro/FocusTimerCard';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { ConfirmDialog } from '../components/ui/confirm-dialog';
import { SideSheet } from '../components/ui/dialog';
import { EmptyState } from '../components/ui/empty-state';
import { ErrorState } from '../components/ui/error-state';
import { Input, Label, Select } from '../components/ui/input';
import { PageHeader } from '../components/ui/page-header';
import { ProgressRing } from '../components/ui/progress-ring';
import { SectionCard } from '../components/ui/section-card';
import { SkeletonCard } from '../components/ui/skeleton-card';
import { StatCard } from '../components/ui/stat-card';
import { useToast } from '../components/ui/toast';
import { useAuth } from '../context/AuthContext';
import { cn } from '../lib/utils';

const DURATION_PRESETS = [25, 45, 60, 90, 120];

const sessionSchema = z.object({
  subjectId: z.string().min(1, 'Select a subject'),
  durationMinutes: z.number().int().min(5, 'Min 5 minutes').max(720, 'Max 720 minutes'),
  dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date'),
  note: z.string().trim().max(200),
});

type SessionFormValues = z.infer<typeof sessionSchema>;

export function ProductivityPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const [days, setDays] = useState<7 | 14 | 30>(7);
  const [filterSubjectId, setFilterSubjectId] = useState('');
  const [page, setPage] = useState(1);
  const [logSheetOpen, setLogSheetOpen] = useState(false);
  const [sessionToDelete, setSessionToDelete] = useState<StudySessionDto | null>(null);

  const timeZone = user?.timezone || 'Asia/Kolkata';
  const todayKey = useMemo(
    () => new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date()),
    [timeZone],
  );

  const subjectsQuery = useQuery({ queryKey: subjectKeys.all, queryFn: listSubjectsApi });
  const analyticsQuery = useQuery({
    queryKey: sessionKeys.analytics(days),
    queryFn: () => getSessionAnalyticsApi(days),
  });
  const sessionsQuery = useQuery({
    queryKey: sessionKeys.list({
      subjectId: filterSubjectId || undefined,
      page,
      limit: 10,
    }),
    queryFn: () =>
      listSessionsApi({
        subjectId: filterSubjectId || undefined,
        page,
        limit: 10,
      }),
  });

  const subjects = useMemo(() => subjectsQuery.data ?? [], [subjectsQuery.data]);
  const analytics = analyticsQuery.data;
  const sessions = sessionsQuery.data?.data ?? [];
  const meta = sessionsQuery.data?.meta;

  const subjectMap = useMemo(() => {
    const map = new Map<string, SubjectDto>();
    for (const s of subjects) map.set(s.id, s);
    return map;
  }, [subjects]);

  const last7Hours = useMemo(() => {
    const dailySeries = analytics?.dailySeries ?? [];
    const recent = dailySeries.slice(-7);
    const mins = recent.reduce((sum, pt) => sum + (pt?.minutes ?? 0), 0);
    return Math.round((mins / 60) * 100) / 100;
  }, [analytics]);

  const activeSubjectData = useMemo(
    () => (analytics?.perSubject ?? []).filter((s) => s.minutes > 0),
    [analytics],
  );

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm<SessionFormValues>({
    resolver: zodResolver(sessionSchema),
    values: {
      subjectId: subjects[0]?.id ?? '',
      durationMinutes: 45,
      dateKey: todayKey,
      note: '',
    },
  });

  const durationWatch = watch('durationMinutes');

  useEffect(() => {
    if (searchParams.get('log') === '1' && !subjectsQuery.isLoading && subjects.length > 0) {
      const paramSubj = searchParams.get('subjectId');
      const paramNote = searchParams.get('note');
      const matchedSubject =
        paramSubj && subjects.some((s) => s.id === paramSubj)
          ? paramSubj
          : subjects[0]?.id ?? '';
      reset({
        subjectId: matchedSubject,
        durationMinutes: 30,
        dateKey: todayKey,
        note: paramNote ? paramNote.slice(0, 200) : '',
      });
      setLogSheetOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('log');
      next.delete('subjectId');
      next.delete('note');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams, subjects, subjectsQuery.isLoading, todayKey, reset]);

  const createMutation = useMutation({
    mutationFn: (values: SessionFormValues) =>
      createSessionApi({
        subjectId: values.subjectId,
        durationMinutes: values.durationMinutes,
        dateKey: values.dateKey,
        note: values.note || undefined,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: sessionKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      toast({ variant: 'success', title: 'Study session logged' });
      setLogSheetOpen(false);
      reset({
        subjectId: subjects[0]?.id ?? '',
        durationMinutes: 45,
        dateKey: todayKey,
        note: '',
      });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not log session',
        description: err instanceof ApiClientError ? err.message : 'Please try again.',
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteSessionApi,
    onSuccess: () => {
      setSessionToDelete(null);
      void queryClient.invalidateQueries({ queryKey: sessionKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      toast({ variant: 'success', title: 'Session deleted' });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Failed to delete session',
        description: err instanceof ApiClientError ? err.message : 'Please try again.',
      });
    },
  });

  if (subjectsQuery.isLoading || analyticsQuery.isLoading) {
    return (
      <div className="space-y-6">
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

  if (subjectsQuery.isError || analyticsQuery.isError) {
    return (
      <ErrorState
        title="Could not load productivity analytics"
        description="Unable to fetch your study sessions and analytics right now."
        onRetry={() => {
          void subjectsQuery.refetch();
          void analyticsQuery.refetch();
        }}
      />
    );
  }

  if (subjects.length === 0) {
    return (
      <div className="space-y-8">
        <PageHeader
          eyebrow="Focus Analytics"
          title="Productivity & Focus"
          description="Run focused Pomodoro rounds or add subjects to unlock study charts and streaks."
        />
        <FocusTimerCard subjects={[]} roundsTodayFromServer={analytics?.focusRoundsToday} />
        <EmptyState
          icon={BarChart3}
          title="Add a subject to start tracking study hours and streaks."
          action={
            <Link to="/attendance">
              <Button variant="gradient">Add your first subject</Button>
            </Link>
          }
          secondaryAction={<LoadSampleDataAction />}
        />
      </div>
    );
  }

  const topSubject = analytics?.perSubject?.[0];
  const windowMultiplier = days / 7;
  const bestDay = analytics?.bestDay ?? null;

  const openLogSheet = () => {
    reset({
      subjectId: subjects[0]?.id ?? '',
      durationMinutes: 45,
      dateKey: todayKey,
      note: '',
    });
    setLogSheetOpen(true);
  };

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Focus Analytics"
        title="Productivity & Focus"
        description="Track study streaks, subject distribution, target rings, and manual focus sessions."
        actions={
          <>
            <div
              role="group"
              aria-label="Analytics window"
              className="inline-flex rounded-control border bg-card p-1 shadow-orbit-sm"
            >
              {([7, 14, 30] as const).map((windowDays) => (
                <button
                  key={windowDays}
                  type="button"
                  aria-pressed={days === windowDays}
                  onClick={() => setDays(windowDays)}
                  className={cn(
                    'rounded-[9px] px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                    days === windowDays
                      ? 'bg-primary text-primary-foreground'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {windowDays}d
                </button>
              ))}
            </div>

            <Button variant="gradient" onClick={openLogSheet}>
              <Plus className="h-4 w-4" />
              Log Session
            </Button>
          </>
        }
      />

      {/* Focus Timer Card */}
      <FocusTimerCard subjects={subjects} roundsTodayFromServer={analytics?.focusRoundsToday} />

      {/* KPI Row */}
      {analytics && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              label={`Last ${days} Days`}
              value={`${analytics.totalHours}h`}
              helper={`${analytics.totalMinutes} minutes focused`}
              icon={Clock}
              tone="info"
            />

            <StatCard
              label="Study Streak"
              value={`${analytics.streakDays}d`}
              helper={
                analytics.streakDays > 0
                  ? 'Consecutive active study days'
                  : 'Log a session today to start a streak'
              }
              icon={Flame}
              tone={analytics.streakDays > 0 ? 'warning' : 'default'}
            />

            <StatCard
              label={`Best Day (${days}d)`}
              value={bestDay ? `${bestDay.hours}h` : '—'}
              helper={
                bestDay
                  ? `${bestDay.label} · ${bestDay.minutes} minutes`
                  : 'No study sessions in this window'
              }
              icon={Sparkles}
              tone={bestDay ? 'success' : 'default'}
            />

            <StatCard
              label={`Top Subject (${days}d)`}
              value={topSubject && topSubject.minutes > 0 ? topSubject.subjectCode : '—'}
              helper={
                topSubject && topSubject.minutes > 0
                  ? `${topSubject.hours}h · ${topSubject.subjectName}`
                  : 'No sessions logged yet'
              }
              icon={Trophy}
              tone="success"
            />
          </div>

          {/* Pomodoro Focus Stats Row */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <StatCard
              label="Focus Rounds Today"
              value={analytics.focusRoundsToday ?? 0}
              helper="Completed Pomodoro focus sessions today"
              icon={Timer}
              tone={(analytics.focusRoundsToday ?? 0) > 0 ? 'success' : 'default'}
            />

            <StatCard
              label="Focus Minutes (This Week)"
              value={`${analytics.weeklyFocusMinutes ?? 0}m`}
              helper="Pomodoro focus time over the last 7 days"
              icon={Clock}
              tone={(analytics.weeklyFocusMinutes ?? 0) > 0 ? 'info' : 'default'}
            />

            <StatCard
              label={`Best Focus Day (${days}d)`}
              value={analytics.bestFocusDay ? `${analytics.bestFocusDay.minutes}m` : '—'}
              helper={
                analytics.bestFocusDay
                  ? `${analytics.bestFocusDay.label} · ${analytics.bestFocusDay.hours}h focused`
                  : 'Complete a focus round to set a record'
              }
              icon={Sparkles}
              tone={analytics.bestFocusDay ? 'warning' : 'default'}
            />
          </div>

          {/* Pomodoro Focus Insights Compact Row */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="h-full hover:shadow-orbit-md">
              <CardContent className="flex h-full flex-col justify-between gap-2 p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Avg Focus Duration
                  </p>
                  <Clock className="h-4 w-4 shrink-0 text-primary" />
                </div>
                <div>
                  <p className="font-display text-xl font-bold tabular-nums text-foreground">
                    {(analytics.averageFocusDurationMinutes ?? 0) > 0
                      ? `${analytics.averageFocusDurationMinutes}m`
                      : '—'}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {(analytics.averageFocusDurationMinutes ?? 0) > 0
                      ? 'Completed focus rounds only'
                      : 'No completed focus rounds yet'}
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className="h-full hover:shadow-orbit-md">
              <CardContent className="flex h-full flex-col justify-between gap-2 p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Weekly Consistency
                  </p>
                  <CalendarCheck2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-success" />
                </div>
                <div>
                  <p className="font-display text-xl font-bold tabular-nums text-foreground">
                    {analytics.weeklyConsistencyDays ?? 0} of 7 days
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Days with at least one study session
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className="h-full hover:shadow-orbit-md">
              <CardContent className="flex h-full flex-col justify-between gap-2 p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Most Productive Time
                  </p>
                  <Sunrise className="h-4 w-4 shrink-0 text-amber-600 dark:text-warning" />
                </div>
                <div>
                  <p className="font-display text-lg font-bold leading-snug text-foreground">
                    {analytics.mostProductiveWindow
                      ? analytics.mostProductiveWindow.label
                      : 'Not enough data yet'}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {analytics.mostProductiveWindow
                      ? `${analytics.mostProductiveWindow.minutes}m focused over last 30 days`
                      : 'Log 5+ sessions in 30 days to see peak hours'}
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className="h-full hover:shadow-orbit-md">
              <CardContent className="flex h-full flex-col justify-between gap-2 p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Rounds This Week
                  </p>
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-sky-600 dark:text-info" />
                </div>
                <div>
                  <p className="font-display text-lg font-bold tabular-nums text-foreground">
                    {analytics.weeklyCompletedFocusRounds ?? 0} completed ·{' '}
                    {analytics.weeklyInterruptedFocusRounds ?? 0} interrupted
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Interrupted rounds do not add study hours
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* Daily & Weekly Target Progress Rings */}
      {analytics && (
        <SectionCard
          title="Study Target Progress"
          description="Live progress against your daily and weekly study targets from your profile."
          action={
            <div className="flex flex-wrap gap-2">
              <Link to="/plan">
                <Button size="sm" variant="outline">
                  <Wand2 className="h-3.5 w-3.5" />
                  Plan My Day
                </Button>
              </Link>
              <Button size="sm" variant="outline" onClick={openLogSheet}>
                <Plus className="h-3.5 w-3.5" />
                Log Session
              </Button>
            </div>
          }
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="flex items-center gap-4 rounded-card border bg-background/60 p-4 sm:p-5">
              <ProgressRing
                value={analytics.todayProgressPct}
                tone={
                  analytics.todayProgressPct >= 100
                    ? 'success'
                    : analytics.todayProgressPct >= 50
                      ? 'brand'
                      : 'warning'
                }
                label={`${analytics.todayProgressPct}%`}
                sublabel="Today"
              />
              <div className="min-w-0 space-y-1">
                <p className="font-display text-sm font-semibold text-foreground">
                  Today&apos;s Focus Target
                </p>
                <p className="text-lg font-bold tabular-nums text-foreground">
                  {analytics.todayHours}h / {analytics.dailyTargetHours}h
                </p>
                <p className="text-xs text-muted-foreground">
                  {analytics.todayHours >= analytics.dailyTargetHours
                    ? 'Daily study goal reached!'
                    : `${Math.max(0, Math.round((analytics.dailyTargetHours - analytics.todayHours) * 10) / 10)}h remaining for today`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 rounded-card border bg-background/60 p-4 sm:p-5">
              <ProgressRing
                value={analytics.weeklyProgressPct}
                tone={
                  analytics.weeklyProgressPct >= 100
                    ? 'success'
                    : analytics.weeklyProgressPct >= 50
                      ? 'brand'
                      : 'warning'
                }
                label={`${analytics.weeklyProgressPct}%`}
                sublabel="7 Days"
              />
              <div className="min-w-0 space-y-1">
                <p className="font-display text-sm font-semibold text-foreground">
                  This Week&apos;s Target
                </p>
                <p className="text-lg font-bold tabular-nums text-foreground">
                  {last7Hours}h / {analytics.weeklyTargetHours}h
                </p>
                <p className="text-xs text-muted-foreground">
                  Based on {analytics.dailyTargetHours}h/day over the last 7 days
                </p>
              </div>
            </div>
          </div>
        </SectionCard>
      )}

      {/* Weekly Chart + Subject Distribution Donut */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <SectionCard
          title={`Daily Study Hours (${days}-Day Window)`}
          description="Total hours studied per day across all subjects."
          className="lg:col-span-7"
        >
          <div
            className="h-72 w-full"
            role="img"
            aria-label={`Daily study hours bar chart over ${days} days totaling ${analytics?.totalHours ?? 0} hours`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={analytics?.dailySeries ?? []}
                margin={{ top: 8, right: 10, left: -16, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="orbitProdBarGrad" x1="0" y1="0" x2="0" y2="1">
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
                  tick={{ fontSize: 11, fill: 'rgb(var(--orbit-muted))' }}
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
                  fill="url(#orbitProdBarGrad)"
                  radius={[8, 8, 0, 0]}
                  maxBarSize={36}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="sr-only">
            {(analytics?.dailySeries ?? []).map((d) => `${d.label}: ${d.hours} hours`).join(', ')}
          </p>
        </SectionCard>

        <SectionCard
          title={`Subject Distribution (${days}d)`}
          description="Share of total study time across subjects."
          className="lg:col-span-5"
        >
          {activeSubjectData.length === 0 ? (
            <EmptyState
              icon={BarChart3}
              title="No sessions in this window"
              description="Generate today's study plan or log a manual session to see your subject distribution."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Link to="/plan">
                    <Button size="sm" variant="outline">
                      <Wand2 className="h-3.5 w-3.5" />
                      Generate Plan
                    </Button>
                  </Link>
                  <Button size="sm" variant="gradient" onClick={openLogSheet}>
                    <Plus className="h-3.5 w-3.5" />
                    Log Session
                  </Button>
                </div>
              }
            />
          ) : (
            <div className="space-y-4">
              <div
                className="relative h-56 w-full"
                role="img"
                aria-label={`Subject distribution donut chart totaling ${analytics?.totalHours ?? 0} hours`}
              >
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={activeSubjectData}
                      dataKey="hours"
                      nameKey="subjectCode"
                      cx="50%"
                      cy="50%"
                      innerRadius={56}
                      outerRadius={84}
                      paddingAngle={3}
                      stroke="rgb(var(--orbit-surface))"
                      strokeWidth={2}
                    >
                      {activeSubjectData.map((entry) => (
                        <Cell key={entry.subjectId} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'rgb(var(--orbit-surface))',
                        borderColor: 'rgb(var(--orbit-border))',
                        borderRadius: '12px',
                        color: 'rgb(var(--orbit-text))',
                        fontSize: '12px',
                        boxShadow: 'var(--orbit-shadow-sm)',
                      }}
                      formatter={(value, _name, item) => {
                        const payload = item?.payload as { subjectName?: string } | undefined;
                        return [`${String(value ?? 0)} hrs`, payload?.subjectName ?? 'Subject'];
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>

                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-display text-xl font-bold tabular-nums">
                    {analytics?.totalHours ?? 0}h
                  </span>
                  <span className="text-[11px] text-muted-foreground">Total</span>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {activeSubjectData.map((item) => {
                  const sharePct =
                    analytics && analytics.totalMinutes > 0
                      ? Math.round((item.minutes / analytics.totalMinutes) * 100)
                      : 0;
                  return (
                    <div
                      key={item.subjectId}
                      className="flex items-center justify-between gap-2 rounded-control border bg-background/60 px-3 py-1.5 text-xs"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: item.color }}
                        />
                        <span className="truncate font-semibold">{item.subjectCode}</span>
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-muted-foreground tabular-nums">
                        {item.hours}h · {sharePct}%
                      </span>
                    </div>
                  );
                })}
              </div>

              <p className="sr-only">
                {activeSubjectData
                  .map((s) => `${s.subjectName}: ${s.hours} hours`)
                  .join(', ')}
              </p>
            </div>
          )}
        </SectionCard>
      </div>

      {/* Target Progress Rings per Subject */}
      {analytics && analytics.perSubject.length > 0 && (
        <SectionCard
          title="Subject Target Progress"
          description={
            days === 7
              ? 'Logged hours against your weekly target per subject.'
              : `Logged hours against your ${days}-day scaled target per subject.`
          }
          action={
            <Link to="/timetable" className="text-xs font-semibold text-primary hover:underline">
              Adjust targets →
            </Link>
          }
        >
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {analytics.perSubject.map((item) => {
              const targetHours =
                Math.round(item.weeklyTargetHours * windowMultiplier * 10) / 10;
              const pct =
                targetHours > 0 ? Math.round((item.hours / targetHours) * 100) : 0;
              const tone =
                pct >= 100 ? 'success' : pct >= 50 ? 'brand' : 'warning';

              return (
                <div
                  key={item.subjectId}
                  className="flex flex-col items-center rounded-card border bg-background/60 p-4 text-center"
                >
                  <ProgressRing
                    value={pct}
                    tone={tone}
                    label={`${pct}%`}
                    sublabel={item.subjectCode}
                  />
                  <p className="mt-3 line-clamp-1 text-sm font-semibold">{item.subjectName}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                    {item.hours}h / {targetHours}h goal
                  </p>
                </div>
              );
            })}
          </div>
        </SectionCard>
      )}

      {/* Recent Sessions List */}
      <SectionCard
        title="Session History"
        description="Manual study logs and completed Plan My Day blocks."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label="Filter sessions by subject"
              className="h-9 w-full sm:w-48"
              value={filterSubjectId}
              onChange={(e) => {
                setFilterSubjectId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Subjects</option>
              {subjects.map((subj) => (
                <option key={subj.id} value={subj.id}>
                  {subj.code} — {subj.name}
                </option>
              ))}
            </Select>
            <Button size="sm" variant="outline" onClick={openLogSheet}>
              <Plus className="h-3.5 w-3.5" />
              Log Session
            </Button>
          </div>
        }
      >
        {sessionsQuery.isLoading ? (
          <SkeletonCard lines={4} />
        ) : sessionsQuery.isError ? (
          <ErrorState
            title="Could not load session history"
            description="Unable to fetch your logged study sessions."
            onRetry={() => void sessionsQuery.refetch()}
          />
        ) : sessions.length === 0 ? (
          <EmptyState
            icon={Clock}
            title="Log your first focus session to build a study streak."
            action={
              <Button size="sm" variant="gradient" onClick={openLogSheet}>
                <Plus className="h-3.5 w-3.5" />
                Log a session
              </Button>
            }
          />
        ) : (
          <>
            <div className="space-y-2.5">
              {sessions.map((ses) => {
                const subj = ses.subjectId ? subjectMap.get(ses.subjectId) : undefined;
                return (
                  <div
                    key={ses.id}
                    className="flex items-center justify-between gap-3 rounded-control border bg-background/60 p-3.5 sm:p-4"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {subj && (
                          <span className="inline-flex items-center gap-1.5 rounded-full border bg-card px-2.5 py-0.5 text-xs font-semibold">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: subj.color }}
                            />
                            {subj.code}
                          </span>
                        )}
                        <Badge
                          variant={
                            ses.source === 'pomodoro'
                              ? 'brand'
                              : ses.source === 'plan'
                                ? 'default'
                                : 'secondary'
                          }
                        >
                          {ses.source === 'pomodoro'
                            ? 'Pomodoro'
                            : ses.source === 'plan'
                              ? 'From Plan'
                              : 'Manual'}
                        </Badge>
                        <span className="font-mono text-xs text-muted-foreground tabular-nums">
                          {ses.dateKey}
                        </span>
                      </div>
                      <p className="truncate text-sm font-medium">
                        {ses.note || subj?.name || 'Study Session'}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-sm font-semibold tabular-nums">
                        <Clock className="h-3.5 w-3.5 text-primary" />
                        {ses.durationMinutes}m
                      </span>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete study session on ${ses.dateKey}`}
                        onClick={() => setSessionToDelete(ses)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-muted-foreground hover:text-destructive" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>

            {meta && meta.totalPages > 1 && (
              <div className="mt-4 flex items-center justify-between border-t pt-3 text-xs text-muted-foreground">
                <span className="tabular-nums">
                  Page {meta.page} of {meta.totalPages} ({meta.total} sessions)
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={meta.page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={meta.page >= meta.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </SectionCard>

      {/* Manual Log Session Side Sheet */}
      <SideSheet
        open={logSheetOpen}
        onClose={() => setLogSheetOpen(false)}
        title="Log Study Session"
        description="Record a manual focus block. Completed Plan My Day blocks are also logged automatically."
      >
        <form onSubmit={handleSubmit((v) => createMutation.mutate(v))} className="space-y-4">
          <div>
            <Label htmlFor="ses-subject">Subject</Label>
            <Select
              id="ses-subject"
              className={cn(
                errors.subjectId &&
                  'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
              )}
              {...register('subjectId')}
            >
              {subjects.map((subj) => (
                <option key={subj.id} value={subj.id}>
                  {subj.code} — {subj.name}
                </option>
              ))}
            </Select>
            {errors.subjectId && (
              <p className="mt-1 text-xs text-red-700 dark:text-destructive">
                {errors.subjectId.message}
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="ses-duration">Duration (minutes)</Label>
            <Input
              id="ses-duration"
              type="number"
              min={5}
              max={720}
              className={cn(
                errors.durationMinutes &&
                  'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
              )}
              {...register('durationMinutes', { valueAsNumber: true })}
            />
            {errors.durationMinutes && (
              <p className="mt-1 text-xs text-red-700 dark:text-destructive">
                {errors.durationMinutes.message}
              </p>
            )}
            <div className="mt-2 flex flex-wrap gap-1.5">
              {DURATION_PRESETS.map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => setValue('durationMinutes', mins, { shouldValidate: true })}
                  className={cn(
                    'rounded-full border px-2.5 py-0.5 text-xs font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                    durationWatch === mins
                      ? 'border-primary bg-primary/15 text-primary'
                      : 'bg-muted/50 text-muted-foreground hover:text-foreground',
                  )}
                >
                  {mins}m
                </button>
              ))}
            </div>
          </div>

          <div>
            <Label htmlFor="ses-date">Date</Label>
            <Input
              id="ses-date"
              type="date"
              className={cn(
                errors.dateKey &&
                  'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
              )}
              {...register('dateKey')}
            />
            {errors.dateKey && (
              <p className="mt-1 text-xs text-red-700 dark:text-destructive">
                {errors.dateKey.message}
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="ses-note">Topic / Note (optional)</Label>
            <Input
              id="ses-note"
              placeholder="e.g., Solved B+ Tree deletion problems"
              {...register('note')}
            />
          </div>

          <div className="flex justify-end gap-2 border-t pt-4">
            <Button type="button" variant="outline" onClick={() => setLogSheetOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="gradient" disabled={createMutation.isPending}>
              {createMutation.isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              Log Session
            </Button>
          </div>
        </form>
      </SideSheet>

      <ConfirmDialog
        open={Boolean(sessionToDelete)}
        onClose={() => setSessionToDelete(null)}
        onConfirm={() => {
          if (sessionToDelete) deleteMutation.mutate(sessionToDelete.id);
        }}
        title="Delete study session?"
        description={
          sessionToDelete
            ? `Remove this ${sessionToDelete.durationMinutes}-minute session from ${sessionToDelete.dateKey}?`
            : 'Remove this study session?'
        }
        confirmLabel="Delete Session"
        isPending={deleteMutation.isPending}
      />
    </div>
  );
}
