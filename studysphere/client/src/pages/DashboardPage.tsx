import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowRight,
  BookCheck,
  CalendarClock,
  CheckCircle2,
  Clock,
  Flame,
  Plus,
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
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { EmptyState } from '../components/ui/empty-state';
import { CardSkeleton } from '../components/ui/skeleton';
import { useToast } from '../components/ui/toast';
import { useAuth } from '../context/AuthContext';
import { cn } from '../lib/utils';

export function DashboardPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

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
        title: 'Study block completed',
        description: 'Added to your weekly study hours.',
      });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not update block',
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

  if (dashboardQuery.isLoading) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      </div>
    );
  }

  if (dashboardQuery.isError || !data) {
    return (
      <EmptyState
        icon={AlertCircle}
        title="Could not load dashboard"
        description="Check your connection and try refreshing your workspace."
        action={<Button onClick={() => void dashboardQuery.refetch()}>Retry</Button>}
      />
    );
  }

  const overdueCount = data.upcomingDeadlines.filter((a) => a.isOverdue).length;
  const planStudyBlocks = data.todayPlan?.blocks.filter((b) => b.type === 'study') ?? [];
  const planDoneCount = planStudyBlocks.filter((b) => b.status === 'done').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">
            Welcome back, {user?.name?.split(' ')[0] || 'Student'}
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {user?.college ? `${user.college}` : 'StudySphere'}
            {user?.semester ? ` · ${user.semester}` : ''} · One Campus. One Dashboard.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link to="/attendance">
            <Button variant="outline" size="sm">
              <Plus className="h-4 w-4" />
              Subjects & Attendance
            </Button>
          </Link>
          <Link to="/plan">
            <Button size="sm">
              <Wand2 className="h-4 w-4" />
              Plan My Day
            </Button>
          </Link>
        </div>
      </div>

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Attendance
              </p>
              <BookCheck className="h-4 w-4 text-primary" />
            </div>
            <p className="mt-2 text-3xl font-bold tabular-nums">
              {data.attendance.overall.totalHeld > 0
                ? `${data.attendance.overall.percentage}%`
                : '—'}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {data.attendance.overall.subjectsBelowTarget > 0 ? (
                <span className="font-medium text-destructive">
                  {data.attendance.overall.subjectsBelowTarget} subject
                  {data.attendance.overall.subjectsBelowTarget === 1 ? '' : 's'} below target
                </span>
              ) : (
                'All subjects on target'
              )}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Open Deadlines
              </p>
              <AlertCircle
                className={cn(
                  'h-4 w-4',
                  overdueCount > 0 ? 'text-destructive' : 'text-primary',
                )}
              />
            </div>
            <p className="mt-2 text-3xl font-bold tabular-nums">
              {data.upcomingDeadlines.length}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {overdueCount > 0 ? (
                <span className="font-medium text-destructive">{overdueCount} overdue</span>
              ) : (
                `${data.upcomingExams.length} upcoming exam${
                  data.upcomingExams.length === 1 ? '' : 's'
                }`
              )}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Today&apos;s Classes
              </p>
              <CalendarClock className="h-4 w-4 text-primary" />
            </div>
            <p className="mt-2 text-3xl font-bold tabular-nums">{data.todayTimetable.length}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {data.todayTimetable[0]
                ? `Next starts at ${data.todayTimetable[0].startTime}`
                : 'No classes scheduled today'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Weekly Focus
              </p>
              <Flame className="h-4 w-4 text-amber-500" />
            </div>
            <p className="mt-2 text-3xl font-bold tabular-nums">{data.weeklyTotalHours}h</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {data.todayLoggedHours}h logged today (target {user?.dailyStudyTargetHours ?? 4}h)
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Main Row: Weekly Study Hours + Today's Plan */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Weekly Study Hours</CardTitle>
              <CardDescription>Hours logged across the last 7 days</CardDescription>
            </div>
            <Link to="/productivity" className="text-xs font-semibold text-primary hover:underline">
              Full analytics →
            </Link>
          </CardHeader>
          <CardContent>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={data.weeklyStudyHours}
                  margin={{ top: 8, right: 8, left: -18, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                  <XAxis
                    dataKey="label"
                    tickLine={false}
                    axisLine={false}
                    tick={{ fontSize: 12, fill: 'hsl(var(--muted-foreground))' }}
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
                    radius={[8, 8, 0, 0]}
                    maxBarSize={44}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Today&apos;s Study Plan</CardTitle>
              <CardDescription>
                {data.todayPlan
                  ? `${planDoneCount}/${planStudyBlocks.length} study blocks completed`
                  : 'No plan generated yet today'}
              </CardDescription>
            </div>
            <Link to="/plan" className="text-xs font-semibold text-primary hover:underline">
              {data.todayPlan ? 'Open planner →' : 'Generate →'}
            </Link>
          </CardHeader>
          <CardContent>
            {!data.todayPlan || data.todayPlan.blocks.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed py-10 text-center">
                <Wand2 className="mb-2 h-6 w-6 text-primary" />
                <p className="text-sm font-medium">Ready to plan your day?</p>
                <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                  Let StudySphere rank deadlines, exams, and low attendance automatically.
                </p>
                <Link to="/plan" className="mt-4">
                  <Button size="sm">Build Today&apos;s Plan</Button>
                </Link>
              </div>
            ) : (
              <div className="space-y-2.5">
                {data.todayPlan.blocks
                  .filter((b) => b.type === 'study')
                  .slice(0, 4)
                  .map((block) => {
                    const isDone = block.status === 'done';
                    return (
                      <div
                        key={block.blockId}
                        className={cn(
                          'flex items-center justify-between gap-2 rounded-xl border p-3',
                          isDone && 'border-emerald-500/35 bg-emerald-500/5',
                        )}
                      >
                        <div className="min-w-0">
                          <p className="font-mono text-[11px] text-muted-foreground">
                            {block.startTime}–{block.endTime} · {block.durationMinutes}m
                          </p>
                          <p
                            className={cn(
                              'truncate text-sm font-medium',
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
          </CardContent>
        </Card>
      </div>

      {/* Bottom Row: Attendance + Deadlines + Today's Timetable */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Attendance Summary */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle>Attendance Health</CardTitle>
            <Link to="/attendance" className="text-xs font-semibold text-primary hover:underline">
              Manage →
            </Link>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.attendance.subjects.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                Add subjects in Attendance to track class percentages.
              </p>
            ) : (
              data.attendance.subjects.slice(0, 5).map((item) => (
                <div key={item.subjectId} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="truncate font-medium">
                      {item.subjectCode} · {item.subjectName}
                    </span>
                    <span
                      className={cn(
                        'font-semibold tabular-nums',
                        item.totalHeld > 0 && item.isBelowTarget
                          ? 'text-destructive'
                          : 'text-foreground',
                      )}
                    >
                      {item.totalHeld > 0 ? `${item.percentage}%` : '—'}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn(
                        'h-full rounded-full',
                        item.totalHeld === 0
                          ? 'bg-muted-foreground/30'
                          : item.isBelowTarget
                            ? 'bg-destructive'
                            : 'bg-emerald-500',
                      )}
                      style={{ width: `${Math.min(100, item.percentage)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Upcoming Deadlines */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle>Upcoming Deadlines</CardTitle>
            <Link to="/assignments" className="text-xs font-semibold text-primary hover:underline">
              View all →
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {data.upcomingDeadlines.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                All caught up! No pending assignments.
              </p>
            ) : (
              data.upcomingDeadlines.slice(0, 5).map((asg) => {
                const subj = subjectMap.get(asg.subjectId);
                const formatted = new Intl.DateTimeFormat('en-IN', {
                  timeZone,
                  month: 'short',
                  day: 'numeric',
                }).format(new Date(asg.dueDate));

                return (
                  <div
                    key={asg.id}
                    className={cn(
                      'flex items-center justify-between gap-2 rounded-xl border p-2.5',
                      asg.isOverdue && 'border-destructive/40 bg-destructive/5',
                    )}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{asg.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {subj?.code ?? 'Subject'} · Due {formatted}
                      </p>
                    </div>
                    <Badge variant={asg.isOverdue ? 'destructive' : 'secondary'}>
                      {asg.isOverdue ? 'Overdue' : asg.priority}
                    </Badge>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        {/* Today's Timetable */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <CardTitle>Today&apos;s Timetable</CardTitle>
            <Link to="/timetable" className="text-xs font-semibold text-primary hover:underline">
              Schedule →
            </Link>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {data.todayTimetable.length === 0 ? (
              <div className="py-6 text-center">
                <p className="text-xs text-muted-foreground">No classes scheduled today.</p>
                <Link
                  to="/timetable"
                  className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                >
                  Configure timetable <ArrowRight className="h-3 w-3" />
                </Link>
              </div>
            ) : (
              data.todayTimetable.map((slot) => {
                const subj = subjectMap.get(slot.subjectId);
                return (
                  <div
                    key={slot.id}
                    className="flex items-center justify-between gap-2 rounded-xl border p-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: subj?.color ?? '#6366f1' }}
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {subj ? `${subj.code} · ${subj.name}` : 'Class'}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {slot.room ? `Room ${slot.room}` : 'Campus'}
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 font-mono text-xs text-muted-foreground">
                      <Clock className="h-3 w-3" />
                      {slot.startTime}
                    </span>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
