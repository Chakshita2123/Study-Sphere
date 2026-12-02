import { useMemo, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { z } from 'zod';
import type { SubjectDto } from '@shared/types/domain';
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
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { EmptyState } from '../components/ui/empty-state';
import { Input, Label, Select } from '../components/ui/input';
import { CardSkeleton } from '../components/ui/skeleton';
import { useToast } from '../components/ui/toast';
import { useAuth } from '../context/AuthContext';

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

  const [days, setDays] = useState<7 | 14 | 30>(7);
  const [filterSubjectId, setFilterSubjectId] = useState('');
  const [page, setPage] = useState(1);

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

  const subjects = subjectsQuery.data ?? [];
  const subjectMap = useMemo(() => {
    const map = new Map<string, SubjectDto>();
    for (const s of subjects) map.set(s.id, s);
    return map;
  }, [subjects]);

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
      void queryClient.invalidateQueries({ queryKey: sessionKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      toast({ variant: 'success', title: 'Session deleted' });
    },
  });

  if (subjectsQuery.isLoading || analyticsQuery.isLoading) {
    return (
      <div className="space-y-4">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  if (subjects.length === 0) {
    return (
      <EmptyState
        icon={BarChart3}
        title="Add your subjects first"
        description="Log study sessions per subject to track weekly hours and target progress."
        action={
          <Link to="/attendance">
            <Button>Go to Subjects & Attendance</Button>
          </Link>
        }
      />
    );
  }

  const analytics = analyticsQuery.data;
  const sessions = sessionsQuery.data?.data ?? [];
  const meta = sessionsQuery.data?.meta;
  const topSubject = analytics?.perSubject[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Productivity Tracker</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Log focused study sessions and monitor weekly &amp; per-subject progress.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-xl border bg-card p-1">
          {([7, 14, 30] as const).map((windowDays) => (
            <button
              key={windowDays}
              type="button"
              onClick={() => setDays(windowDays)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                days === windowDays
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {windowDays}d
            </button>
          ))}
        </div>
      </div>

      {/* KPI Row */}
      {analytics && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="p-5">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Last {days} Days
              </p>
              <p className="mt-2 text-3xl font-bold tabular-nums">{analytics.totalHours}h</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {analytics.totalMinutes} minutes focused
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Today&apos;s Focus
              </p>
              <p className="mt-2 text-3xl font-bold tabular-nums">{analytics.todayHours}h</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Daily goal: {analytics.dailyTargetHours}h
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Study Streak
                </p>
                <Flame className="h-4 w-4 text-amber-500" />
              </div>
              <p className="mt-2 text-3xl font-bold tabular-nums">
                {analytics.streakDays}d
              </p>
              <p className="mt-1 text-xs text-muted-foreground">Consecutive active days</p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Top Subject ({days}d)
              </p>
              <p className="mt-2 truncate text-xl font-bold">
                {topSubject && topSubject.minutes > 0 ? topSubject.subjectCode : '—'}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {topSubject && topSubject.minutes > 0
                  ? `${topSubject.hours}h · ${topSubject.subjectName}`
                  : 'Log a session to start'}
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Log Session + Daily Chart */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-4">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Plus className="h-4 w-4 text-primary" />
              Log Study Session
            </CardTitle>
            <CardDescription>
              Completed Plan My Day blocks are also logged here automatically.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleSubmit((v) => createMutation.mutate(v))}
              className="space-y-4"
            >
              <div>
                <Label htmlFor="ses-subject">Subject</Label>
                <Select id="ses-subject" {...register('subjectId')}>
                  {subjects.map((subj) => (
                    <option key={subj.id} value={subj.id}>
                      {subj.code} — {subj.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <Label htmlFor="ses-duration">Duration (minutes)</Label>
                <Input
                  id="ses-duration"
                  type="number"
                  min={5}
                  max={720}
                  {...register('durationMinutes', { valueAsNumber: true })}
                />
                {errors.durationMinutes && (
                  <p className="mt-1 text-xs text-destructive">
                    {errors.durationMinutes.message}
                  </p>
                )}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {DURATION_PRESETS.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setValue('durationMinutes', mins, { shouldValidate: true })}
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                        durationWatch === mins
                          ? 'border-primary bg-primary/15 text-primary'
                          : 'bg-muted/50 text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {mins}m
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <Label htmlFor="ses-date">Date</Label>
                <Input id="ses-date" type="date" {...register('dateKey')} />
              </div>

              <div>
                <Label htmlFor="ses-note">Topic / Note (optional)</Label>
                <Input
                  id="ses-note"
                  placeholder="e.g., Solved deadlock numericals"
                  {...register('note')}
                />
              </div>

              <Button type="submit" className="w-full" disabled={createMutation.isPending}>
                {createMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                Log Session
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-8">
          <CardHeader>
            <CardTitle>Daily Focus Hours ({days}-Day Window)</CardTitle>
            <CardDescription>
              Total hours studied per day across all subjects
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={analytics?.dailySeries ?? []}
                  margin={{ top: 8, right: 10, left: -16, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                  />
                  <YAxis
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
                    unit="h"
                  />
                  <Tooltip
                    cursor={{ fill: 'hsl(var(--muted) / 0.5)' }}
                    contentStyle={{
                      backgroundColor: 'hsl(var(--card))',
                      borderColor: 'hsl(var(--border))',
                      borderRadius: '0.75rem',
                      color: 'hsl(var(--card-foreground))',
                      fontSize: '12px',
                    }}
                    formatter={(value) => [`${String(value ?? 0)} hrs`, 'Studied']}
                  />
                  <Bar
                    dataKey="hours"
                    fill="hsl(var(--primary))"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={36}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Per-Subject Breakdown Chart & Table */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Hours by Subject ({days}d)</CardTitle>
            <CardDescription>Comparison across your active subjects</CardDescription>
          </CardHeader>
          <CardContent>
            {analytics && analytics.perSubject.some((s) => s.minutes > 0) ? (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={analytics.perSubject}
                    layout="vertical"
                    margin={{ top: 4, right: 16, left: 4, bottom: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      horizontal={false}
                      stroke="hsl(var(--border))"
                    />
                    <XAxis
                      type="number"
                      tickLine={false}
                      axisLine={false}
                      unit="h"
                      tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
                    />
                    <YAxis
                      type="category"
                      dataKey="subjectCode"
                      tickLine={false}
                      axisLine={false}
                      width={64}
                      tick={{ fontSize: 12, fill: 'hsl(var(--foreground))' }}
                    />
                    <Tooltip
                      cursor={{ fill: 'hsl(var(--muted) / 0.4)' }}
                      contentStyle={{
                        backgroundColor: 'hsl(var(--card))',
                        borderColor: 'hsl(var(--border))',
                        borderRadius: '0.75rem',
                        color: 'hsl(var(--card-foreground))',
                        fontSize: '12px',
                      }}
                      formatter={(value) => [`${String(value ?? 0)} hrs`, 'Logged']}
                    />
                    <Bar dataKey="hours" radius={[0, 6, 6, 0]} maxBarSize={24}>
                      {analytics.perSubject.map((entry) => (
                        <Cell key={entry.subjectId} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="py-12 text-center text-sm text-muted-foreground">
                No study sessions recorded in this window yet.
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Session History</CardTitle>
              <CardDescription>Manual sessions and completed Plan My Day blocks</CardDescription>
            </div>
            <Select
              aria-label="Filter sessions by subject"
              className="w-48"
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
          </CardHeader>

          <CardContent>
            {sessions.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No study sessions found.
              </p>
            ) : (
              <>
                <div className="space-y-2.5">
                  {sessions.map((ses) => {
                    const subj = subjectMap.get(ses.subjectId);
                    return (
                      <div
                        key={ses.id}
                        className="flex items-center justify-between gap-3 rounded-xl border p-3"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            {subj && (
                              <Badge
                                variant="outline"
                                style={{ borderColor: subj.color, color: subj.color }}
                              >
                                {subj.code}
                              </Badge>
                            )}
                            <Badge variant={ses.source === 'plan' ? 'default' : 'secondary'}>
                              {ses.source === 'plan' ? 'From Plan' : 'Manual'}
                            </Badge>
                            <span className="font-mono text-xs text-muted-foreground">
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
                            aria-label="Delete session"
                            onClick={() => deleteMutation.mutate(ses.id)}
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
                    <span>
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
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
