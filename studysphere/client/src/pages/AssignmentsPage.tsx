import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowUpDown,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Circle,
  Clock,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import type {
  AssignmentDto,
  AssignmentPriority,
  AssignmentStatus,
  SubjectDto,
} from '@shared/types/domain';
import {
  assignmentKeys,
  deleteAssignmentApi,
  listAssignmentsApi,
  updateAssignmentApi,
} from '../api/assignments.api';
import { ApiClientError } from '../api/client';
import { listSubjectsApi, subjectKeys } from '../api/subjects.api';
import { AssignmentFormDialog } from '../components/assignments/AssignmentFormDialog';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { EmptyState } from '../components/ui/empty-state';
import { Input, Select } from '../components/ui/input';
import { CardSkeleton } from '../components/ui/skeleton';
import { useToast } from '../components/ui/toast';
import { useAuth } from '../context/AuthContext';
import { cn } from '../lib/utils';

const STATUS_LABELS: Record<AssignmentStatus, string> = {
  todo: 'To Do',
  in_progress: 'In Progress',
  completed: 'Completed',
};

export function AssignmentsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AssignmentDto | null>(null);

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

  const assignmentsQuery = useQuery({
    queryKey: assignmentKeys.list({
      subjectId: subjectId || undefined,
      status,
      priority,
      overdue: overdueOnly ? 'true' : '',
      q: searchQuery.trim() || undefined,
      sortBy,
      sortOrder,
      page,
      limit: 12,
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
        page,
        limit: 12,
      }),
  });

  const subjectMap = useMemo(() => {
    const map = new Map<string, SubjectDto>();
    for (const s of subjectsQuery.data ?? []) {
      map.set(s.id, s);
    }
    return map;
  }, [subjectsQuery.data]);

  const toggleStatusMutation = useMutation({
    mutationFn: ({ id, nextStatus }: { id: string; nextStatus: AssignmentStatus }) =>
      updateAssignmentApi(id, { status: nextStatus }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: assignmentKeys.all });
      toast({ variant: 'success', title: 'Status updated' });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Failed to update status',
        description: error instanceof ApiClientError ? error.message : 'Please try again.',
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteAssignmentApi,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: assignmentKeys.all });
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

  const subjects = subjectsQuery.data ?? [];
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Assignment Manager</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Organize deadlines, priorities, and estimated hours across all subjects.
          </p>
        </div>

        <Button
          disabled={subjects.length === 0}
          onClick={() => {
            setEditing(null);
            setModalOpen(true);
          }}
        >
          <Plus className="h-4 w-4" />
          Add Assignment
        </Button>
      </div>

      {/* Filters & Sorting Bar */}
      <Card>
        <CardContent className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search assignments..."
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
              title={`Sort ${sortOrder === 'asc' ? 'ascending' : 'descending'}`}
              aria-label="Toggle sort direction"
              onClick={() => setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
            >
              <ArrowUpDown className="h-4 w-4" />
            </Button>
          </div>

          <div className="flex items-center gap-2 sm:col-span-2 lg:col-span-6">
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
        <div className="space-y-3">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : subjects.length === 0 ? (
        <EmptyState
          icon={CheckCircle2}
          title="Add a subject first"
          description="Assignments belong to a subject. Create your semester subjects in Attendance & Subjects first."
          action={
            <Link to="/attendance">
              <Button>Go to Subjects & Attendance</Button>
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
              onClick={() => {
                setEditing(null);
                setModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Add Assignment
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {assignments.map((item) => {
            const subj = subjectMap.get(item.subjectId);
            const isCompleted = item.status === 'completed';
            const nextStatus: AssignmentStatus = isCompleted ? 'todo' : 'completed';

            return (
              <Card
                key={item.id}
                className={cn(
                  'transition-colors',
                  item.isOverdue && 'border-destructive/60 bg-destructive/5',
                  isCompleted && 'opacity-75',
                )}
              >
                <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <button
                      type="button"
                      onClick={() =>
                        toggleStatusMutation.mutate({ id: item.id, nextStatus })
                      }
                      aria-label={isCompleted ? 'Mark incomplete' : 'Mark completed'}
                      className="mt-0.5 shrink-0 text-muted-foreground hover:text-primary"
                    >
                      {isCompleted ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                      ) : (
                        <Circle className="h-5 w-5" />
                      )}
                    </button>

                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {subj && (
                          <Badge
                            variant="outline"
                            className="font-semibold"
                            style={{ borderColor: subj.color, color: subj.color }}
                          >
                            {subj.code}
                          </Badge>
                        )}
                        <Badge
                          variant={
                            item.priority === 'high'
                              ? 'destructive'
                              : item.priority === 'medium'
                                ? 'warning'
                                : 'secondary'
                          }
                        >
                          {item.priority}
                        </Badge>
                        <Badge variant={isCompleted ? 'success' : 'secondary'}>
                          {STATUS_LABELS[item.status]}
                        </Badge>
                        {item.isOverdue && (
                          <Badge variant="destructive" className="gap-1">
                            <AlertCircle className="h-3 w-3" />
                            Overdue
                          </Badge>
                        )}
                      </div>

                      <h3
                        className={cn(
                          'text-base font-semibold',
                          isCompleted && 'line-through text-muted-foreground',
                        )}
                      >
                        {item.title}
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
                          item.isOverdue ? 'text-destructive font-semibold' : 'text-foreground',
                        )}
                      >
                        Due {formatDueDate(item.dueDate)}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-muted-foreground sm:justify-end">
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
                          setModalOpen(true);
                        }}
                      >
                        <Pencil className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete ${item.title}`}
                        onClick={() => deleteMutation.mutate(item.id)}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}

          {meta && meta.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
              <span>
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
      )}

      <AssignmentFormDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        subjects={subjects}
        editingAssignment={editing}
      />
    </div>
  );
}
