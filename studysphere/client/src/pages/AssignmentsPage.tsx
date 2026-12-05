import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowUpDown,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Columns3,
  List,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import type { PaginationMeta } from '@shared/types/api';
import type {
  AssignmentDto,
  AssignmentPriority,
  AssignmentStatus,
  DashboardDto,
  SubjectDto,
} from '@shared/types/domain';
import {
  assignmentKeys,
  deleteAssignmentApi,
  listAssignmentsApi,
  updateAssignmentApi,
} from '../api/assignments.api';
import { ApiClientError } from '../api/client';
import { dashboardKeys } from '../api/dashboard.api';
import { listSubjectsApi, subjectKeys } from '../api/subjects.api';
import { AssignmentFormDialog } from '../components/assignments/AssignmentFormDialog';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { ConfirmDialog } from '../components/ui/confirm-dialog';
import { EmptyState } from '../components/ui/empty-state';
import { ErrorState } from '../components/ui/error-state';
import { Input, Select } from '../components/ui/input';
import { PageHeader } from '../components/ui/page-header';
import { PriorityBadge } from '../components/ui/priority-badge';
import { SkeletonCard } from '../components/ui/skeleton-card';
import { useToast } from '../components/ui/toast';
import { useAuth } from '../context/AuthContext';
import { cn } from '../lib/utils';

type ViewMode = 'list' | 'board';

const STATUS_COLUMNS: Array<{
  status: AssignmentStatus;
  label: string;
  dotClass: string;
}> = [
  { status: 'todo', label: 'To Do', dotClass: 'bg-muted-foreground' },
  { status: 'in_progress', label: 'In Progress', dotClass: 'bg-info' },
  { status: 'completed', label: 'Completed', dotClass: 'bg-success' },
];

const STATUS_LABELS: Record<AssignmentStatus, string> = {
  todo: 'To Do',
  in_progress: 'In Progress',
  completed: 'Completed',
};

export function AssignmentsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<AssignmentDto | null>(null);
  const [assignmentToDelete, setAssignmentToDelete] = useState<AssignmentDto | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [status, setStatus] = useState<AssignmentStatus | ''>('');
  const [priority, setPriority] = useState<AssignmentPriority | ''>('');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'dueDate' | 'priority' | 'createdAt'>('dueDate');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(1);

  const timeZone = user?.timezone || 'Asia/Kolkata';

  const subjectsQuery = useQuery({
    queryKey: subjectKeys.all,
    queryFn: listSubjectsApi,
  });

  const subjects = useMemo(() => subjectsQuery.data ?? [], [subjectsQuery.data]);

  useEffect(() => {
    if (searchParams.get('new') === '1' && !subjectsQuery.isLoading) {
      if (subjects.length > 0) {
        setEditing(null);
        setSheetOpen(true);
      }
      const next = new URLSearchParams(searchParams);
      next.delete('new');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams, subjects.length, subjectsQuery.isLoading]);

  const queryLimit = viewMode === 'board' ? 50 : 12;
  const queryPage = viewMode === 'board' ? 1 : page;

  const assignmentsQuery = useQuery({
    queryKey: assignmentKeys.list({
      subjectId: subjectId || undefined,
      status,
      priority,
      overdue: overdueOnly ? 'true' : '',
      q: searchQuery.trim() || undefined,
      sortBy,
      sortOrder,
      page: queryPage,
      limit: queryLimit,
    }),
    queryFn: () =>
      listAssignmentsApi({
        subjectId: subjectId || undefined,
        status,
        priority,
        overdue: overdueOnly ? 'true' : '',
        q: searchQuery.trim() || undefined,
        sortBy,
        sortOrder,
        page: queryPage,
        limit: queryLimit,
      }),
  });

  const subjectMap = useMemo(() => {
    const map = new Map<string, SubjectDto>();
    for (const s of subjects) {
      map.set(s.id, s);
    }
    return map;
  }, [subjects]);

  const toggleStatusMutation = useMutation({
    mutationFn: ({ id, nextStatus }: { id: string; nextStatus: AssignmentStatus }) =>
      updateAssignmentApi(id, { status: nextStatus }),
    onMutate: async ({ id, nextStatus }) => {
      await Promise.all([
        queryClient.cancelQueries({ queryKey: assignmentKeys.all }),
        queryClient.cancelQueries({ queryKey: dashboardKeys.all }),
      ]);

      const previousQueries = queryClient.getQueriesData<{
        data: AssignmentDto[];
        meta?: PaginationMeta;
      }>({ queryKey: assignmentKeys.all });
      const previousDashboard = queryClient.getQueryData<DashboardDto>(dashboardKeys.all);

      const nowIso = new Date().toISOString();
      const nowMs = Date.now();
      for (const [key, cached] of previousQueries) {
        if (!cached) continue;
        queryClient.setQueryData(key, {
          ...cached,
          data: cached.data.map((item) => {
            if (item.id !== id) return item;
            const dueMs = new Date(item.dueDate).getTime();
            return {
              ...item,
              status: nextStatus,
              isOverdue: nextStatus !== 'completed' && dueMs < nowMs,
              completedAt: nextStatus === 'completed' ? nowIso : undefined,
            };
          }),
        });
      }

      if (previousDashboard) {
        queryClient.setQueryData<DashboardDto>(dashboardKeys.all, {
          ...previousDashboard,
          upcomingDeadlines:
            nextStatus === 'completed'
              ? previousDashboard.upcomingDeadlines.filter((item) => item.id !== id)
              : previousDashboard.upcomingDeadlines,
        });
      }

      return { previousQueries, previousDashboard };
    },
    onError: (error, _vars, context) => {
      if (context?.previousQueries) {
        for (const [key, snapshot] of context.previousQueries) {
          queryClient.setQueryData(key, snapshot);
        }
      }
      if (context?.previousDashboard) {
        queryClient.setQueryData(dashboardKeys.all, context.previousDashboard);
      }
      toast({
        variant: 'error',
        title: 'Failed to update assignment',
        description: error instanceof ApiClientError ? error.message : 'Please try again.',
      });
    },
    onSuccess: (_updated, vars) => {
      toast({
        variant: 'success',
        title:
          vars.nextStatus === 'completed'
            ? 'Assignment completed'
            : `Moved to ${STATUS_LABELS[vars.nextStatus]}`,
      });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: assignmentKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteAssignmentApi,
    onSuccess: () => {
      setAssignmentToDelete(null);
      void queryClient.invalidateQueries({ queryKey: assignmentKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      toast({ variant: 'success', title: 'Assignment deleted' });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Failed to delete assignment',
        description: error instanceof ApiClientError ? error.message : 'Please try again.',
      });
    },
  });

  const assignments = assignmentsQuery.data?.data ?? [];
  const meta = assignmentsQuery.data?.meta;

  const formatDueDate = (iso: string) =>
    new Intl.DateTimeFormat('en-IN', {
      timeZone,
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));

  const renderCheckButton = (item: AssignmentDto) => {
    const isCompleted = item.status === 'completed';
    const nextStatus: AssignmentStatus = isCompleted ? 'todo' : 'completed';

    return (
      <button
        type="button"
        role="checkbox"
        aria-checked={isCompleted}
        aria-label={isCompleted ? `Mark "${item.title}" incomplete` : `Complete "${item.title}"`}
        onClick={() => toggleStatusMutation.mutate({ id: item.id, nextStatus })}
        className={cn(
          'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition-all duration-200 ease-orbit focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50',
          isCompleted
            ? 'scale-105 border-success bg-success text-white shadow-orbit-sm'
            : 'border-border bg-card text-transparent hover:border-primary/60',
        )}
      >
        <Check className={cn('h-3.5 w-3.5 transition-transform duration-200', isCompleted ? 'scale-100' : 'scale-0')} />
      </button>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Coursework Orbit"
        title="Assignments"
        description="Filter deadlines, switch between list and board views, and edit tasks in a side sheet."
        actions={
          <>
            <div
              role="group"
              aria-label="Assignment view mode"
              className="inline-flex rounded-control border bg-card p-1 shadow-orbit-sm"
            >
              <button
                type="button"
                aria-pressed={viewMode === 'list'}
                onClick={() => setViewMode('list')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-[9px] px-3 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                  viewMode === 'list'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <List className="h-3.5 w-3.5" />
                List
              </button>
              <button
                type="button"
                aria-pressed={viewMode === 'board'}
                onClick={() => setViewMode('board')}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-[9px] px-3 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                  viewMode === 'board'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Columns3 className="h-3.5 w-3.5" />
                Board
              </button>
            </div>

            <Button
              variant="gradient"
              disabled={subjects.length === 0}
              onClick={() => {
                setEditing(null);
                setSheetOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Add Assignment
            </Button>
          </>
        }
      />

      {/* Filters & Sorting Bar */}
      <Card>
        <CardContent className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 sm:p-5 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search assignments..."
              aria-label="Search assignments"
              className="pl-9"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <Select
            aria-label="Filter by subject"
            value={subjectId}
            onChange={(e) => {
              setSubjectId(e.target.value);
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

          <Select
            aria-label="Filter by status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value as AssignmentStatus | '');
              setPage(1);
            }}
          >
            <option value="">All Statuses</option>
            <option value="todo">To Do</option>
            <option value="in_progress">In Progress</option>
            <option value="completed">Completed</option>
          </Select>

          <Select
            aria-label="Filter by priority"
            value={priority}
            onChange={(e) => {
              setPriority(e.target.value as AssignmentPriority | '');
              setPage(1);
            }}
          >
            <option value="">All Priorities</option>
            <option value="high">High Priority</option>
            <option value="medium">Medium Priority</option>
            <option value="low">Low Priority</option>
          </Select>

          <div className="flex gap-2">
            <Select
              aria-label="Sort by"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as 'dueDate' | 'priority' | 'createdAt');
                setPage(1);
              }}
            >
              <option value="dueDate">Due Date</option>
              <option value="priority">Priority</option>
              <option value="createdAt">Newest</option>
            </Select>
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-10 w-10 shrink-0"
              title={`Sort ${sortOrder === 'asc' ? 'ascending' : 'descending'}`}
              aria-label={`Toggle sort direction (currently ${sortOrder === 'asc' ? 'ascending' : 'descending'})`}
              onClick={() => setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
            >
              <ArrowUpDown className="h-4 w-4" />
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-6">
            <Button
              type="button"
              size="sm"
              variant={overdueOnly ? 'destructive' : 'outline'}
              onClick={() => {
                setOverdueOnly((prev) => !prev);
                setPage(1);
              }}
            >
              <AlertCircle className="h-3.5 w-3.5" />
              {overdueOnly ? 'Showing Overdue Only' : 'Overdue Only'}
            </Button>
            {(searchQuery || subjectId || status || priority || overdueOnly) && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setSearchQuery('');
                  setSubjectId('');
                  setStatus('');
                  setPriority('');
                  setOverdueOnly(false);
                  setPage(1);
                }}
              >
                Reset filters
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Content */}
      {subjectsQuery.isLoading || assignmentsQuery.isLoading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
        </div>
      ) : subjectsQuery.isError || assignmentsQuery.isError ? (
        <ErrorState
          title="Could not load assignments"
          description="Unable to fetch your assignments right now."
          onRetry={() => {
            void subjectsQuery.refetch();
            void assignmentsQuery.refetch();
          }}
        />
      ) : subjects.length === 0 ? (
        <EmptyState
          icon={CheckCircle2}
          title="Add a subject first"
          description="Assignments belong to a subject. Create your semester subjects in Attendance first."
          action={
            <Link to="/attendance">
              <Button>Go to Attendance &amp; Subjects</Button>
            </Link>
          }
        />
      ) : assignments.length === 0 ? (
        <EmptyState
          icon={CheckCircle2}
          title="No assignments found"
          description="Add upcoming coursework, labs, or project milestones to keep deadlines on your radar."
          action={
            <Button
              variant="gradient"
              onClick={() => {
                setEditing(null);
                setSheetOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Add Assignment
            </Button>
          }
        />
      ) : viewMode === 'list' ? (
        <div className="space-y-3">
          {assignments.map((item) => {
            const subj = subjectMap.get(item.subjectId);
            const isCompleted = item.status === 'completed';

            return (
              <Card
                key={item.id}
                className={cn(
                  'overflow-hidden transition-all duration-200 ease-orbit hover:shadow-orbit-md',
                  item.isOverdue && !isCompleted && 'border-destructive/50 bg-destructive/5',
                  isCompleted && 'opacity-80',
                )}
              >
                <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
                  <div className="flex min-w-0 items-start gap-3">
                    {renderCheckButton(item)}

                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        {subj && (
                          <span className="inline-flex items-center gap-1.5 rounded-full border bg-background px-2.5 py-0.5 text-xs font-semibold">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: subj.color }}
                            />
                            {subj.code}
                          </span>
                        )}
                        <PriorityBadge
                          priority={item.priority}
                          overdue={item.isOverdue && !isCompleted}
                        />
                        <Badge variant={isCompleted ? 'success' : 'secondary'}>
                          {STATUS_LABELS[item.status]}
                        </Badge>
                      </div>

                      <h3 className="text-base font-semibold leading-snug">
                        <span
                          className={cn(
                            'orbit-strike',
                            isCompleted && 'orbit-strike-done text-muted-foreground',
                          )}
                        >
                          {item.title}
                        </span>
                      </h3>

                      {item.description && (
                        <p className="line-clamp-2 text-xs text-muted-foreground">
                          {item.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 sm:justify-end">
                    <div className="text-left sm:text-right">
                      <p
                        className={cn(
                          'text-xs font-medium tabular-nums',
                          item.isOverdue && !isCompleted
                            ? 'font-semibold text-red-700 dark:text-destructive'
                            : 'text-foreground',
                        )}
                      >
                        Due {formatDueDate(item.dueDate)}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground tabular-nums sm:justify-end">
                        <Clock className="h-3 w-3" />
                        Est. {item.estimatedHours}h
                      </p>
                    </div>

                    <div className="flex items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Edit ${item.title}`}
                        onClick={() => {
                          setEditing(item);
                          setSheetOpen(true);
                        }}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete ${item.title}`}
                        onClick={() => setAssignmentToDelete(item)}
                      >
                        <Trash2 className="h-4 w-4 text-red-700 dark:text-destructive" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}

          {meta && meta.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
              <span className="tabular-nums">
                Page {meta.page} of {meta.totalPages} ({meta.total} assignments)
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
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {STATUS_COLUMNS.map((col) => {
            const colItems = assignments.filter((a) => a.status === col.status);
            return (
              <div
                key={col.status}
                className="flex flex-col rounded-card border bg-muted/40 p-4"
              >
                <div className="mb-3 flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <span className={cn('h-2.5 w-2.5 rounded-full', col.dotClass)} />
                    <h2 className="font-display text-sm font-semibold">{col.label}</h2>
                  </div>
                  <Badge variant="secondary" className="tabular-nums">
                    {colItems.length}
                  </Badge>
                </div>

                {colItems.length === 0 ? (
                  <p className="rounded-control border border-dashed bg-card/50 px-3 py-8 text-center text-xs text-muted-foreground">
                    No {col.label.toLowerCase()} tasks
                  </p>
                ) : (
                  <div className="space-y-3">
                    {colItems.map((item) => {
                      const subj = subjectMap.get(item.subjectId);
                      const isCompleted = item.status === 'completed';

                      return (
                        <Card
                          key={item.id}
                          className={cn(
                            'transition-all duration-200 ease-orbit hover:shadow-orbit-md',
                            item.isOverdue &&
                              !isCompleted &&
                              'border-destructive/50 bg-destructive/5',
                            isCompleted && 'opacity-80',
                          )}
                        >
                          <CardContent className="space-y-3 p-4 sm:p-4">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {subj && (
                                  <span className="inline-flex items-center gap-1.5 rounded-full border bg-background px-2 py-0.5 text-[11px] font-semibold">
                                    <span
                                      className="h-2 w-2 rounded-full"
                                      style={{ backgroundColor: subj.color }}
                                    />
                                    {subj.code}
                                  </span>
                                )}
                                <PriorityBadge
                                  priority={item.priority}
                                  overdue={item.isOverdue && !isCompleted}
                                />
                              </div>

                              <div className="flex shrink-0 items-center gap-0.5">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7"
                                  aria-label={`Edit ${item.title}`}
                                  onClick={() => {
                                    setEditing(item);
                                    setSheetOpen(true);
                                  }}
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7"
                                  aria-label={`Delete ${item.title}`}
                                  onClick={() => setAssignmentToDelete(item)}
                                >
                                  <Trash2 className="h-3.5 w-3.5 text-red-700 dark:text-destructive" />
                                </Button>
                              </div>
                            </div>

                            <div className="flex items-start gap-2.5">
                              {renderCheckButton(item)}
                              <div className="min-w-0 flex-1">
                                <h3 className="text-sm font-semibold leading-snug">
                                  <span
                                    className={cn(
                                      'orbit-strike',
                                      isCompleted && 'orbit-strike-done text-muted-foreground',
                                    )}
                                  >
                                    {item.title}
                                  </span>
                                </h3>
                                {item.description && (
                                  <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                                    {item.description}
                                  </p>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-2 border-t pt-2.5 text-[11px]">
                              <span
                                className={cn(
                                  'font-medium tabular-nums',
                                  item.isOverdue && !isCompleted
                                    ? 'font-semibold text-red-700 dark:text-destructive'
                                    : 'text-muted-foreground',
                                )}
                              >
                                {formatDueDate(item.dueDate)}
                              </span>
                              <span className="flex items-center gap-1 text-muted-foreground tabular-nums">
                                <Clock className="h-3 w-3" />
                                {item.estimatedHours}h
                              </span>
                            </div>

                            <Select
                              aria-label={`Change status for ${item.title}`}
                              value={item.status}
                              onChange={(e) =>
                                toggleStatusMutation.mutate({
                                  id: item.id,
                                  nextStatus: e.target.value as AssignmentStatus,
                                })
                              }
                              className="h-8 text-xs"
                            >
                              <option value="todo">To Do</option>
                              <option value="in_progress">In Progress</option>
                              <option value="completed">Completed</option>
                            </Select>
                          </CardContent>
                        </Card>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <AssignmentFormDialog
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        subjects={subjects}
        editingAssignment={editing}
      />

      <ConfirmDialog
        open={Boolean(assignmentToDelete)}
        onClose={() => setAssignmentToDelete(null)}
        onConfirm={() => {
          if (assignmentToDelete) deleteMutation.mutate(assignmentToDelete.id);
        }}
        title={
          assignmentToDelete
            ? `Delete "${assignmentToDelete.title}"?`
            : 'Delete assignment?'
        }
        description="This permanently removes the assignment from your coursework list and future day plans."
        confirmLabel="Delete Assignment"
        isPending={deleteMutation.isPending}
      />
    </div>
  );
}
