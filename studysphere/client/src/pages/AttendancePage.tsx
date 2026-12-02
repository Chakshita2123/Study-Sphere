import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  BookOpen,
  CalendarPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Slash,
  Trash2,
  X,
} from 'lucide-react';
import type { AttendanceStatus, SubjectDto } from '@shared/types/domain';
import {
  attendanceKeys,
  createAttendanceApi,
  deleteAttendanceApi,
  getAttendanceSummaryApi,
  listAttendanceApi,
} from '../api/attendance.api';
import { ApiClientError } from '../api/client';
import { deleteSubjectApi, listSubjectsApi, subjectKeys } from '../api/subjects.api';
import { MarkAttendanceDialog } from '../components/attendance/MarkAttendanceDialog';
import { SubjectFormDialog } from '../components/attendance/SubjectFormDialog';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { EmptyState } from '../components/ui/empty-state';
import { Select } from '../components/ui/input';
import { CardSkeleton } from '../components/ui/skeleton';
import { useToast } from '../components/ui/toast';
import { useAuth } from '../context/AuthContext';
import { cn } from '../lib/utils';

export function AttendancePage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<SubjectDto | null>(null);
  const [logModalOpen, setLogModalOpen] = useState(false);
  const [logSubjectId, setLogSubjectId] = useState<string | undefined>(undefined);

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

  const subjectMap = useMemo(() => {
    const map = new Map<string, SubjectDto>();
    for (const subject of subjectsQuery.data ?? []) {
      map.set(subject.id, subject);
    }
    return map;
  }, [subjectsQuery.data]);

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
    onSuccess: (_record, vars) => {
      void queryClient.invalidateQueries({ queryKey: attendanceKeys.all });
      toast({
        variant: 'success',
        title: `Marked ${vars.status} for today`,
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not mark attendance',
        description:
          error instanceof ApiClientError
            ? error.message
            : 'Try logging via the Custom Date dialog.',
      });
    },
  });

  const deleteSubjectMutation = useMutation({
    mutationFn: deleteSubjectApi,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: subjectKeys.all });
      void queryClient.invalidateQueries({ queryKey: attendanceKeys.all });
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
      void queryClient.invalidateQueries({ queryKey: attendanceKeys.all });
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

  const subjects = subjectsQuery.data ?? [];
  const summary = summaryQuery.data;
  const records = logsQuery.data?.data ?? [];
  const meta = logsQuery.data?.meta;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Subjects & Attendance</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Track class percentages, safe bunks, and recovery targets per subject.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {subjects.length > 0 && (
            <Button
              variant="outline"
              onClick={() => {
                setLogSubjectId(subjects[0]?.id);
                setLogModalOpen(true);
              }}
            >
              <CalendarPlus className="h-4 w-4" />
              Log Custom Class
            </Button>
          )}
          <Button
            onClick={() => {
              setEditingSubject(null);
              setSubjectModalOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Add Subject
          </Button>
        </div>
      </div>

      {/* Overall KPI Cards */}
      {summary && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Card>
            <CardContent className="p-5">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Overall Attendance
              </p>
              <p className="mt-2 text-3xl font-bold tabular-nums">
                {summary.overall.totalHeld > 0 ? `${summary.overall.percentage}%` : '—'}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {summary.overall.attended} attended of {summary.overall.totalHeld} held classes
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Active Subjects
              </p>
              <p className="mt-2 text-3xl font-bold tabular-nums">{subjects.length}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Target configurable per subject
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="p-5">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                Subjects Below Target
              </p>
              <p
                className={cn(
                  'mt-2 text-3xl font-bold tabular-nums',
                  summary.overall.subjectsBelowTarget > 0
                    ? 'text-destructive'
                    : 'text-emerald-600 dark:text-emerald-400',
                )}
              >
                {summary.overall.subjectsBelowTarget}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {summary.overall.subjectsBelowTarget > 0
                  ? 'Prioritized automatically in Plan My Day'
                  : 'All subjects on track'}
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Subject Cards Grid */}
      {subjectsQuery.isLoading || summaryQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : subjects.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No subjects added yet"
          description="Add your semester subjects to track attendance percentages, assignment deadlines, and AI study plans."
          action={
            <Button
              onClick={() => {
                setEditingSubject(null);
                setSubjectModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Add Your First Subject
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {(summary?.subjects ?? []).map((item) => {
            const subject = subjectMap.get(item.subjectId);
            const barWidth = Math.min(100, Math.max(0, item.percentage));

            return (
              <Card key={item.subjectId} className="overflow-hidden">
                <div className="h-1.5 w-full" style={{ backgroundColor: item.color }} />
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <Badge variant="secondary">{item.subjectCode}</Badge>
                        {subject && (
                          <span className="text-xs text-muted-foreground">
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
                          onClick={() => {
                            if (
                              window.confirm(
                                `Delete ${item.subjectName} and all its attendance records?`,
                              )
                            ) {
                              deleteSubjectMutation.mutate(item.subjectId);
                            }
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      </div>
                    )}
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  <div>
                    <div className="flex items-baseline justify-between">
                      <span className="text-2xl font-bold tabular-nums">
                        {item.totalHeld > 0 ? `${item.percentage}%` : '—'}
                      </span>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {item.attended}/{item.totalHeld} · Target {item.targetPercentage}%
                      </span>
                    </div>

                    <div className="relative mt-2 h-2 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all',
                          item.totalHeld === 0
                            ? 'bg-muted-foreground/30'
                            : item.isBelowTarget
                              ? 'bg-destructive'
                              : 'bg-emerald-500',
                        )}
                        style={{ width: `${barWidth}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    {item.totalHeld === 0 ? (
                      <Badge variant="secondary">No classes logged yet</Badge>
                    ) : item.isBelowTarget ? (
                      <Badge variant="destructive" className="gap-1.5">
                        <AlertTriangle className="h-3 w-3" />
                        {item.classesMustAttend === -1
                          ? '100% target unreachable after absence'
                          : `Must attend next ${item.classesMustAttend} class${
                              item.classesMustAttend === 1 ? '' : 'es'
                            }`}
                      </Badge>
                    ) : (
                      <Badge variant="success">
                        Can still miss {item.classesCanMiss} class
                        {item.classesCanMiss === 1 ? '' : 'es'}
                      </Badge>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-1">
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
                      className="border-emerald-500/30 hover:bg-emerald-500/10 hover:text-emerald-700 dark:hover:text-emerald-300"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Present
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
                      className="border-destructive/30 hover:bg-destructive/10 hover:text-destructive"
                    >
                      <X className="h-3.5 w-3.5" />
                      Absent
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={quickMarkMutation.isPending}
                      onClick={() => {
                        setLogSubjectId(item.subjectId);
                        setLogModalOpen(true);
                      }}
                    >
                      <Slash className="h-3 w-3" />
                      Slot
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Attendance History Table */}
      {subjects.length > 0 && (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle>Attendance Log</CardTitle>
              <p className="mt-1 text-xs text-muted-foreground">
                Showing recent entries ({todayKey} in {timeZone})
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Select
                aria-label="Filter by subject"
                className="w-44"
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
                className="w-36"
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
          </CardHeader>

          <CardContent>
            {logsQuery.isLoading ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Loading attendance records...
              </p>
            ) : records.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No attendance records match your filters.
              </p>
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
                            <td className="py-2.5 pr-4 font-mono text-xs">{rec.dateKey}</td>
                            <td className="py-2.5 pr-4 font-medium">
                              {subj ? `${subj.code} · ${subj.name}` : 'Subject'}
                            </td>
                            <td className="py-2.5 pr-4 text-muted-foreground">{rec.slot}</td>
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
                                aria-label="Delete attendance record"
                                onClick={() => deleteRecordMutation.mutate(rec.id)}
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
                    <span>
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
          </CardContent>
        </Card>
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
      />
    </div>
  );
}
