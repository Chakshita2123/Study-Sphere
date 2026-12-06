import { useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Ban,
  BookCheck,
  BookOpen,
  CalendarDays,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  GraduationCap,
  HelpCircle,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import type {
  AttendanceRecordDto,
  AttendanceStatus,
  DashboardDto,
  SubjectDto,
} from '@shared/types/domain';
import {
  attendanceKeys,
  createAttendanceApi,
  deleteAttendanceApi,
  getAttendanceSummaryApi,
  listAttendanceApi,
  type AttendanceSummaryData,
} from '../api/attendance.api';
import { ApiClientError } from '../api/client';
import { dashboardKeys } from '../api/dashboard.api';
import { deleteSubjectApi, listSubjectsApi, subjectKeys } from '../api/subjects.api';
import { getTodayTimetableApi, timetableKeys } from '../api/timetable.api';
import { AttendanceCalendar } from '../components/attendance/AttendanceCalendar';
import { MarkAttendanceDialog } from '../components/attendance/MarkAttendanceDialog';
import { SubjectFormDialog } from '../components/attendance/SubjectFormDialog';
import { LoadSampleDataAction } from '../components/onboarding/useSampleData';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { ConfirmDialog } from '../components/ui/confirm-dialog';
import { EmptyState } from '../components/ui/empty-state';
import { ErrorState } from '../components/ui/error-state';
import { Select } from '../components/ui/input';
import { PageHeader } from '../components/ui/page-header';
import { ProgressRing } from '../components/ui/progress-ring';
import { SectionCard } from '../components/ui/section-card';
import { SkeletonCard } from '../components/ui/skeleton-card';
import { StatCard } from '../components/ui/stat-card';
import { useToast } from '../components/ui/toast';
import { useAuth } from '../context/AuthContext';
import {
  applyOptimisticAttendanceSummary,
  getAttendanceHumanSentence,
  getAttendanceRingTone,
} from '../lib/attendanceMath';
import { cn } from '../lib/utils';

export function AttendancePage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const calendarRef = useRef<HTMLDivElement | null>(null);

  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<SubjectDto | null>(null);
  const [logModalOpen, setLogModalOpen] = useState(false);
  const [logSubjectId, setLogSubjectId] = useState<string | undefined>(undefined);
  const [logDateKey, setLogDateKey] = useState<string | undefined>(undefined);

  const [calendarSubjectId, setCalendarSubjectId] = useState<string>('');
  const [subjectToDelete, setSubjectToDelete] = useState<SubjectDto | null>(null);
  const [recordToDelete, setRecordToDelete] = useState<AttendanceRecordDto | null>(null);

  const [filterSubjectId, setFilterSubjectId] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<AttendanceStatus | ''>('');
  const [page, setPage] = useState<number>(1);

  const timeZone = user?.timezone || 'Asia/Kolkata';
  const todayKey = useMemo(
    () => new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date()),
    [timeZone],
  );

  const subjectsQuery = useQuery({
    queryKey: subjectKeys.all,
    queryFn: listSubjectsApi,
  });

  const summaryQuery = useQuery({
    queryKey: attendanceKeys.summary,
    queryFn: getAttendanceSummaryApi,
  });

  const todayTimetableQuery = useQuery({
    queryKey: timetableKeys.today,
    queryFn: getTodayTimetableApi,
  });

  const logsQuery = useQuery({
    queryKey: attendanceKeys.list({
      subjectId: filterSubjectId || undefined,
      status: filterStatus,
      page,
      limit: 10,
    }),
    queryFn: () =>
      listAttendanceApi({
        subjectId: filterSubjectId || undefined,
        status: filterStatus,
        page,
        limit: 10,
      }),
  });

  const subjects = useMemo(() => subjectsQuery.data ?? [], [subjectsQuery.data]);

  const subjectMap = useMemo(() => {
    const map = new Map<string, SubjectDto>();
    for (const subject of subjects) {
      map.set(subject.id, subject);
    }
    return map;
  }, [subjects]);

  const activeCalendarSubjectId =
    calendarSubjectId && subjectMap.has(calendarSubjectId)
      ? calendarSubjectId
      : subjects[0]?.id ?? '';

  const quickMarkMutation = useMutation({
    mutationFn: ({
      subjectId,
      status,
    }: {
      subjectId: string;
      status: AttendanceStatus;
    }) =>
      createAttendanceApi({
        subjectId,
        dateKey: todayKey,
        slot: 'auto',
        status,
      }),
    onMutate: async ({ subjectId, status }) => {
      await Promise.all([
        queryClient.cancelQueries({ queryKey: attendanceKeys.summary }),
        queryClient.cancelQueries({ queryKey: dashboardKeys.all }),
      ]);
      const previousSummary = queryClient.getQueryData<AttendanceSummaryData>(
        attendanceKeys.summary,
      );
      const previousDashboard = queryClient.getQueryData<DashboardDto>(dashboardKeys.all);

      if (previousSummary) {
        queryClient.setQueryData<AttendanceSummaryData>(
          attendanceKeys.summary,
          applyOptimisticAttendanceSummary(previousSummary, subjectId, status),
        );
      }

      if (previousDashboard) {
        queryClient.setQueryData<DashboardDto>(dashboardKeys.all, {
          ...previousDashboard,
          attendance: applyOptimisticAttendanceSummary(
            previousDashboard.attendance,
            subjectId,
            status,
          ),
        });
      }

      return { previousSummary, previousDashboard };
    },
    onError: (error, _vars, context) => {
      if (context?.previousSummary) {
        queryClient.setQueryData(attendanceKeys.summary, context.previousSummary);
      }
      if (context?.previousDashboard) {
        queryClient.setQueryData(dashboardKeys.all, context.previousDashboard);
      }
      toast({
        variant: 'error',
        title: 'Could not mark attendance',
        description:
          error instanceof ApiClientError
            ? error.message
            : 'Try logging via the Log Custom Class dialog.',
      });
    },
    onSuccess: (_record, vars) => {
      const subj = subjectMap.get(vars.subjectId);
      toast({
        variant: 'success',
        title: `Marked ${vars.status} for today`,
        description: subj ? `${subj.code} · ${subj.name}` : undefined,
      });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: attendanceKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });

  const deleteSubjectMutation = useMutation({
    mutationFn: deleteSubjectApi,
    onSuccess: () => {
      setSubjectToDelete(null);
      void queryClient.invalidateQueries({ queryKey: subjectKeys.all });
      void queryClient.invalidateQueries({ queryKey: attendanceKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      toast({ variant: 'success', title: 'Subject deleted' });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Failed to delete subject',
        description: error instanceof ApiClientError ? error.message : 'Please try again.',
      });
    },
  });

  const deleteRecordMutation = useMutation({
    mutationFn: deleteAttendanceApi,
    onSuccess: () => {
      setRecordToDelete(null);
      void queryClient.invalidateQueries({ queryKey: attendanceKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      toast({ variant: 'success', title: 'Attendance record removed' });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Failed to delete record',
        description: error instanceof ApiClientError ? error.message : 'Please try again.',
      });
    },
  });

  const summary = summaryQuery.data;
  const records = logsQuery.data?.data ?? [];
  const meta = logsQuery.data?.meta;

  const openCustomLog = (subjectId?: string, dateKey?: string) => {
    setLogSubjectId(subjectId ?? subjects[0]?.id);
    setLogDateKey(dateKey ?? todayKey);
    setLogModalOpen(true);
  };

  const focusSubjectCalendar = (subjectId: string) => {
    setCalendarSubjectId(subjectId);
    calendarRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Attendance Guardrails"
        title="Attendance & Subjects"
        description="Track safe-bunk margins, recovery counts, and daily class history per subject."
        actions={
          <>
            {subjects.length > 0 && (
              <Button variant="outline" onClick={() => openCustomLog()}>
                <CalendarPlus className="h-4 w-4" />
                Log Custom Class
              </Button>
            )}
            <Button
              variant="gradient"
              onClick={() => {
                setEditingSubject(null);
                setSubjectModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Add Subject
            </Button>
          </>
        }
      />

      {/* Overall KPI Cards */}
      {summary && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatCard
            label="Overall Attendance"
            value={summary.overall.totalHeld > 0 ? `${summary.overall.percentage}%` : '—'}
            helper={`${summary.overall.attended} attended of ${summary.overall.totalHeld} held classes`}
            icon={BookCheck}
            tone={summary.overall.subjectsBelowTarget > 0 ? 'warning' : 'success'}
          />

          <StatCard
            label="Active Subjects"
            value={subjects.length}
            helper="Individual target configurable per subject"
            icon={GraduationCap}
            tone="info"
          />

          <StatCard
            label="Subjects Below Target"
            value={summary.overall.subjectsBelowTarget}
            helper={
              summary.overall.subjectsBelowTarget > 0
                ? 'Prioritized automatically in Plan My Day'
                : 'All tracked subjects are on track'
            }
            icon={AlertTriangle}
            tone={summary.overall.subjectsBelowTarget > 0 ? 'danger' : 'success'}
          />
        </div>
      )}

      {/* Today's Scheduled Classes Quick Mark */}
      {(todayTimetableQuery.data?.length ?? 0) > 0 && (
        <SectionCard
          title="Today's Scheduled Classes"
          description="One-tap present for classes on your timetable today."
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {todayTimetableQuery.data?.map((slot) => {
              const subj = subjectMap.get(slot.subjectId);
              return (
                <div
                  key={slot.id}
                  className="flex items-center justify-between gap-3 rounded-control border bg-background/60 p-3.5 sm:p-4"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="h-8 w-1 shrink-0 rounded-full"
                      style={{ backgroundColor: subj?.color ?? '#4F46E5' }}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">
                        {subj ? `${subj.code} · ${subj.name}` : 'Scheduled Class'}
                      </p>
                      <p className="font-mono text-[11px] text-muted-foreground tabular-nums">
                        {slot.startTime}–{slot.endTime}
                        {slot.room ? ` · ${slot.room}` : ''}
                      </p>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={quickMarkMutation.isPending}
                    onClick={() =>
                      quickMarkMutation.mutate({
                        subjectId: slot.subjectId,
                        status: 'present',
                      })
                    }
                    className="shrink-0 border-success/30 text-emerald-700 hover:bg-success/10 dark:text-success"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Present
                  </Button>
                </div>
              );
            })}
          </div>
        </SectionCard>
      )}

      {/* Subject Cards Grid */}
      {subjectsQuery.isLoading || summaryQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
        </div>
      ) : subjectsQuery.isError || summaryQuery.isError ? (
        <ErrorState
          title="Could not load attendance"
          description="Unable to reach the attendance summary endpoint right now."
          onRetry={() => {
            void subjectsQuery.refetch();
            void summaryQuery.refetch();
          }}
        />
      ) : subjects.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="Add your subjects to track attendance and safe-bunk limits."
          action={
            <Button
              variant="gradient"
              onClick={() => {
                setEditingSubject(null);
                setSubjectModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Add your first subject
            </Button>
          }
          secondaryAction={<LoadSampleDataAction />}
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {(summary?.subjects ?? []).map((item) => {
            const subject = subjectMap.get(item.subjectId);
            const ringTone = getAttendanceRingTone(item);
            const humanSentence = getAttendanceHumanSentence(item);

            return (
              <Card
                key={item.subjectId}
                className="flex h-full flex-col overflow-hidden hover:shadow-orbit-md"
              >
                <div className="h-1.5 w-full" style={{ backgroundColor: item.color }} />
                <CardHeader>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant="secondary">{item.subjectCode}</Badge>
                        {subject && (
                          <span className="text-xs text-muted-foreground tabular-nums">
                            Diff {subject.difficulty}/5
                          </span>
                        )}
                      </div>
                      <CardTitle className="mt-2 truncate">{item.subjectName}</CardTitle>
                    </div>

                    {subject && (
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`View calendar for ${item.subjectName}`}
                          title="View subject calendar"
                          onClick={() => focusSubjectCalendar(item.subjectId)}
                        >
                          <CalendarDays className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Edit ${item.subjectName}`}
                          onClick={() => {
                            setEditingSubject(subject);
                            setSubjectModalOpen(true);
                          }}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Delete ${item.subjectName}`}
                          onClick={() => setSubjectToDelete(subject)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-red-700 dark:text-destructive" />
                        </Button>
                      </div>
                    )}
                  </div>
                </CardHeader>

                <CardContent className="flex flex-1 flex-col justify-between gap-4">
                  {/* Ring + Percentage + Human Sentence */}
                  <div className="flex items-center gap-4">
                    <ProgressRing
                      value={item.totalHeld === 0 ? 0 : item.percentage}
                      size={88}
                      strokeWidth={7}
                      tone={ringTone}
                      label={item.totalHeld > 0 ? `${Math.round(item.percentage)}%` : '—'}
                      sublabel={`${item.attended}/${item.totalHeld}`}
                    />

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-display text-xl font-bold tabular-nums">
                          {item.totalHeld > 0 ? `${item.percentage}%` : '—'}
                        </span>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          Target {item.targetPercentage}%
                        </span>
                      </div>

                      <p
                        className={cn(
                          'text-xs font-medium leading-relaxed tabular-nums',
                          item.totalHeld === 0
                            ? 'text-muted-foreground'
                            : ringTone === 'danger'
                              ? 'text-red-700 dark:text-destructive'
                              : ringTone === 'warning'
                                ? 'text-amber-800 dark:text-warning'
                                : 'text-emerald-700 dark:text-success',
                        )}
                      >
                        {humanSentence}
                      </p>
                    </div>
                  </div>

                  {/* Quick Today Actions */}
                  <div className="space-y-2 border-t pt-3.5">
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                      <span className="font-semibold uppercase tracking-wider">
                        Quick Mark Today
                      </span>
                      <button
                        type="button"
                        onClick={() => openCustomLog(item.subjectId, todayKey)}
                        className="font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                      >
                        Custom slot →
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={quickMarkMutation.isPending}
                        onClick={() =>
                          quickMarkMutation.mutate({
                            subjectId: item.subjectId,
                            status: 'present',
                          })
                        }
                        aria-label={`Mark ${item.subjectName} Present today`}
                        className="border-success/30 px-2 text-emerald-700 hover:bg-success/10 dark:text-success"
                      >
                        <Check className="h-3.5 w-3.5 shrink-0" />
                        <span>Present</span>
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={quickMarkMutation.isPending}
                        onClick={() =>
                          quickMarkMutation.mutate({
                            subjectId: item.subjectId,
                            status: 'absent',
                          })
                        }
                        aria-label={`Mark ${item.subjectName} Absent today`}
                        className="border-destructive/30 px-2 text-red-700 hover:bg-destructive/10 dark:text-destructive"
                      >
                        <X className="h-3.5 w-3.5 shrink-0" />
                        <span>Absent</span>
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={quickMarkMutation.isPending}
                        onClick={() =>
                          quickMarkMutation.mutate({
                            subjectId: item.subjectId,
                            status: 'cancelled',
                          })
                        }
                        aria-label={`Mark ${item.subjectName} Cancelled today`}
                        className="px-2 text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <Ban className="h-3.5 w-3.5 shrink-0" />
                        <span>Cancel</span>
                      </Button>
                    </div>

                    <div className="pt-1">
                      <Link
                        to={`/assistant?tab=quiz&subjectId=${item.subjectId}`}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-control border bg-background/70 px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                      >
                        <HelpCircle className="h-3.5 w-3.5" />
                        Quiz me on this
                      </Link>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Calendar-style history per subject */}
      {subjects.length > 0 && (
        <div ref={calendarRef}>
          <AttendanceCalendar
            subjects={subjects}
            selectedSubjectId={activeCalendarSubjectId}
            onSelectSubject={setCalendarSubjectId}
            todayKey={todayKey}
            onRequestLogDate={(subjId, dateKey) => openCustomLog(subjId, dateKey)}
            onRequestDeleteRecord={(rec) => setRecordToDelete(rec)}
          />
        </div>
      )}

      {/* Detailed Attendance Log */}
      {subjects.length > 0 && (
        <SectionCard
          title="Attendance Log"
          description={`Recent entries (${todayKey} in ${timeZone})`}
          action={
            <div className="flex flex-wrap gap-2">
              <Select
                aria-label="Filter by subject"
                className="h-9 w-full sm:w-44"
                value={filterSubjectId}
                onChange={(e) => {
                  setFilterSubjectId(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">All Subjects</option>
                {subjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.code} — {subject.name}
                  </option>
                ))}
              </Select>
              <Select
                aria-label="Filter by status"
                className="h-9 w-full sm:w-36"
                value={filterStatus}
                onChange={(e) => {
                  setFilterStatus(e.target.value as AttendanceStatus | '');
                  setPage(1);
                }}
              >
                <option value="">All Statuses</option>
                <option value="present">Present</option>
                <option value="absent">Absent</option>
                <option value="cancelled">Cancelled</option>
              </Select>
            </div>
          }
        >
          {logsQuery.isLoading ? (
            <SkeletonCard lines={4} />
          ) : logsQuery.isError ? (
            <ErrorState
              title="Could not load attendance log"
              description="Unable to fetch your attendance entries."
              onRetry={() => void logsQuery.refetch()}
            />
          ) : records.length === 0 ? (
            <EmptyState
              icon={BookCheck}
              title={
                filterSubjectId || filterStatus
                  ? 'No attendance records match your filters.'
                  : 'Log a class to start your attendance history.'
              }
              action={
                filterSubjectId || filterStatus ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setFilterSubjectId('');
                      setFilterStatus('');
                      setPage(1);
                    }}
                  >
                    Clear filters
                  </Button>
                ) : (
                  <Button size="sm" onClick={() => openCustomLog()}>
                    <CalendarPlus className="h-4 w-4" />
                    Log a class
                  </Button>
                )
              }
            />
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b text-xs uppercase text-muted-foreground">
                      <th className="py-2.5 pr-4 font-medium">Date</th>
                      <th className="py-2.5 pr-4 font-medium">Subject</th>
                      <th className="py-2.5 pr-4 font-medium">Slot</th>
                      <th className="py-2.5 pr-4 font-medium">Status</th>
                      <th className="py-2.5 pr-4 font-medium">Note</th>
                      <th className="py-2.5 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {records.map((rec) => {
                      const subj = subjectMap.get(rec.subjectId);
                      return (
                        <tr key={rec.id} className="hover:bg-muted/40">
                          <td className="whitespace-nowrap py-2.5 pr-4 font-mono text-xs tabular-nums">
                            {rec.dateKey}
                          </td>
                          <td className="py-2.5 pr-4 font-medium">
                            {subj ? `${subj.code} · ${subj.name}` : 'Subject'}
                          </td>
                          <td className="py-2.5 pr-4 text-muted-foreground tabular-nums">
                            {rec.slot}
                          </td>
                          <td className="py-2.5 pr-4">
                            <Badge
                              variant={
                                rec.status === 'present'
                                  ? 'success'
                                  : rec.status === 'absent'
                                    ? 'destructive'
                                    : 'secondary'
                              }
                            >
                              {rec.status}
                            </Badge>
                          </td>
                          <td className="py-2.5 pr-4 text-xs text-muted-foreground">
                            {rec.note || '—'}
                          </td>
                          <td className="py-2.5 text-right">
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`Delete attendance record on ${rec.dateKey}`}
                              onClick={() => setRecordToDelete(rec)}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-muted-foreground hover:text-destructive" />
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {meta && meta.totalPages > 1 && (
                <div className="mt-4 flex items-center justify-between border-t pt-3 text-xs text-muted-foreground">
                  <span className="tabular-nums">
                    Page {meta.page} of {meta.totalPages} ({meta.total} records)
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
      )}

      <SubjectFormDialog
        open={subjectModalOpen}
        onClose={() => setSubjectModalOpen(false)}
        editingSubject={editingSubject}
      />

      <MarkAttendanceDialog
        open={logModalOpen}
        onClose={() => setLogModalOpen(false)}
        subjects={subjects}
        defaultSubjectId={logSubjectId}
        defaultDateKey={logDateKey}
      />

      <ConfirmDialog
        open={Boolean(subjectToDelete)}
        onClose={() => setSubjectToDelete(null)}
        onConfirm={() => {
          if (subjectToDelete) deleteSubjectMutation.mutate(subjectToDelete.id);
        }}
        title={
          subjectToDelete
            ? `Delete ${subjectToDelete.name}?`
            : 'Delete subject?'
        }
        description="This removes the subject along with its attendance logs, assignments, and scheduled exams."
        confirmLabel="Delete Subject"
        isPending={deleteSubjectMutation.isPending}
      />

      <ConfirmDialog
        open={Boolean(recordToDelete)}
        onClose={() => setRecordToDelete(null)}
        onConfirm={() => {
          if (recordToDelete) deleteRecordMutation.mutate(recordToDelete.id);
        }}
        title="Remove attendance entry?"
        description={
          recordToDelete
            ? `Remove the ${recordToDelete.status} entry on ${recordToDelete.dateKey} (slot ${recordToDelete.slot})?`
            : 'Remove this attendance entry?'
        }
        confirmLabel="Remove Entry"
        isPending={deleteRecordMutation.isPending}
      />
    </div>
  );
}
