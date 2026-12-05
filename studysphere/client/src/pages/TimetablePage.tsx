import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarClock,
  Clock,
  GraduationCap,
  MapPin,
  Minus,
  Pencil,
  Plus,
  Target,
  Trash2,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import type { ExamDto, SubjectDto, TimetableSlotDto } from '@shared/types/domain';
import { ApiClientError } from '../api/client';
import { dashboardKeys } from '../api/dashboard.api';
import { deleteExamApi, examKeys, listExamsApi } from '../api/exams.api';
import { listSubjectsApi, subjectKeys, updateSubjectApi } from '../api/subjects.api';
import { deleteTimetableSlotApi, listTimetableApi, timetableKeys } from '../api/timetable.api';
import { ExamFormDialog } from '../components/timetable/ExamFormDialog';
import { DAYS_OF_WEEK, TimetableSlotDialog } from '../components/timetable/TimetableSlotDialog';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { ConfirmDialog } from '../components/ui/confirm-dialog';
import { EmptyState } from '../components/ui/empty-state';
import { ErrorState } from '../components/ui/error-state';
import { PageHeader } from '../components/ui/page-header';
import { SectionCard } from '../components/ui/section-card';
import { SkeletonCard } from '../components/ui/skeleton-card';
import { useToast } from '../components/ui/toast';
import { useAuth } from '../context/AuthContext';
import { getExamCountdown } from '../lib/examCountdown';
import { cn } from '../lib/utils';

const WEEKDAY_INDEX: Record<string, 0 | 1 | 2 | 3 | 4 | 5 | 6> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

function getTodayDayOfWeek(timeZone: string): 0 | 1 | 2 | 3 | 4 | 5 | 6 {
  const short = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short' }).format(
    new Date(),
  );
  return WEEKDAY_INDEX[short] ?? 1;
}

export function TimetablePage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const timeZone = user?.timezone || 'Asia/Kolkata';
  const todayDow = getTodayDayOfWeek(timeZone);

  const [selectedDay, setSelectedDay] = useState<0 | 1 | 2 | 3 | 4 | 5 | 6>(todayDow);
  const [slotModalOpen, setSlotModalOpen] = useState(false);
  const [editingSlot, setEditingSlot] = useState<TimetableSlotDto | null>(null);
  const [defaultDay, setDefaultDay] = useState<0 | 1 | 2 | 3 | 4 | 5 | 6>(todayDow);

  const [examModalOpen, setExamModalOpen] = useState(false);
  const [editingExam, setEditingExam] = useState<ExamDto | null>(null);

  const [slotToDelete, setSlotToDelete] = useState<TimetableSlotDto | null>(null);
  const [examToDelete, setExamToDelete] = useState<ExamDto | null>(null);

  const subjectsQuery = useQuery({ queryKey: subjectKeys.all, queryFn: listSubjectsApi });
  const timetableQuery = useQuery({ queryKey: timetableKeys.all, queryFn: listTimetableApi });
  const examsQuery = useQuery({ queryKey: examKeys.all, queryFn: () => listExamsApi() });

  const subjectMap = useMemo(() => {
    const map = new Map<string, SubjectDto>();
    for (const s of subjectsQuery.data ?? []) map.set(s.id, s);
    return map;
  }, [subjectsQuery.data]);

  const slotsByDay = useMemo(() => {
    const map = new Map<number, TimetableSlotDto[]>();
    for (const day of DAYS_OF_WEEK) map.set(day.value, []);
    for (const slot of timetableQuery.data ?? []) {
      const list = map.get(slot.dayOfWeek) ?? [];
      list.push(slot);
      map.set(slot.dayOfWeek, list);
    }
    for (const [day, list] of map.entries()) {
      list.sort((a, b) => a.startTime.localeCompare(b.startTime));
      map.set(day, list);
    }
    return map;
  }, [timetableQuery.data]);

  const sortedExams = useMemo(() => {
    return [...(examsQuery.data ?? [])].sort(
      (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
    );
  }, [examsQuery.data]);

  const deleteSlotMutation = useMutation({
    mutationFn: deleteTimetableSlotApi,
    onMutate: async (slotId) => {
      await queryClient.cancelQueries({ queryKey: timetableKeys.all });
      const previousSlots = queryClient.getQueryData<TimetableSlotDto[]>(timetableKeys.all);
      if (previousSlots) {
        queryClient.setQueryData<TimetableSlotDto[]>(
          timetableKeys.all,
          previousSlots.filter((s) => s.id !== slotId),
        );
      }
      setSlotToDelete(null);
      return { previousSlots };
    },
    onSuccess: () => {
      toast({ variant: 'success', title: 'Class slot deleted' });
    },
    onError: (err, _slotId, ctx) => {
      if (ctx?.previousSlots) {
        queryClient.setQueryData(timetableKeys.all, ctx.previousSlots);
      }
      toast({
        variant: 'error',
        title: 'Delete failed',
        description: err instanceof ApiClientError ? err.message : 'Try again.',
      });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: timetableKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });

  const deleteExamMutation = useMutation({
    mutationFn: deleteExamApi,
    onMutate: async (examId) => {
      await queryClient.cancelQueries({ queryKey: examKeys.all });
      const previousExams = queryClient.getQueryData<ExamDto[]>(examKeys.all);
      if (previousExams) {
        queryClient.setQueryData<ExamDto[]>(
          examKeys.all,
          previousExams.filter((e) => e.id !== examId),
        );
      }
      setExamToDelete(null);
      return { previousExams };
    },
    onSuccess: () => {
      toast({ variant: 'success', title: 'Exam deleted' });
    },
    onError: (err, _examId, ctx) => {
      if (ctx?.previousExams) {
        queryClient.setQueryData(examKeys.all, ctx.previousExams);
      }
      toast({
        variant: 'error',
        title: 'Delete failed',
        description: err instanceof ApiClientError ? err.message : 'Try again.',
      });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: examKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });

  const adjustTargetMutation = useMutation({
    mutationFn: ({ id, hours }: { id: string; hours: number }) =>
      updateSubjectApi(id, { weeklyStudyTargetHours: hours }),
    onMutate: async ({ id, hours }) => {
      await queryClient.cancelQueries({ queryKey: subjectKeys.all });
      const previousSubjects = queryClient.getQueryData<SubjectDto[]>(subjectKeys.all);
      if (previousSubjects) {
        queryClient.setQueryData<SubjectDto[]>(
          subjectKeys.all,
          previousSubjects.map((s) =>
            s.id === id ? { ...s, weeklyStudyTargetHours: hours } : s,
          ),
        );
      }
      return { previousSubjects };
    },
    onSuccess: () => {
      toast({ variant: 'success', title: 'Weekly study target updated' });
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.previousSubjects) {
        queryClient.setQueryData(subjectKeys.all, ctx.previousSubjects);
      }
      toast({
        variant: 'error',
        title: 'Could not update target',
        description: err instanceof ApiClientError ? err.message : 'Try again.',
      });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: subjectKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });

  const subjects = subjectsQuery.data ?? [];

  if (subjectsQuery.isLoading || timetableQuery.isLoading || examsQuery.isLoading) {
    return (
      <div className="space-y-6">
        <SkeletonCard lines={4} />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
        </div>
      </div>
    );
  }

  if (subjectsQuery.isError || timetableQuery.isError || examsQuery.isError) {
    return (
      <ErrorState
        title="Could not load timetable & exams"
        description="Unable to fetch your weekly schedule or exam dates."
        onRetry={() => {
          void subjectsQuery.refetch();
          void timetableQuery.refetch();
          void examsQuery.refetch();
        }}
      />
    );
  }

  if (subjects.length === 0) {
    return (
      <EmptyState
        icon={CalendarClock}
        title="Add your subjects first"
        description="Your weekly timetable and exam countdowns link directly to your semester subjects."
        action={
          <Link to="/attendance">
            <Button variant="gradient">Go to Attendance &amp; Subjects</Button>
          </Link>
        }
      />
    );
  }

  const sundayHasSlots = (slotsByDay.get(0)?.length ?? 0) > 0;
  const desktopDays = sundayHasSlots
    ? DAYS_OF_WEEK
    : DAYS_OF_WEEK.filter((d) => d.value !== 0);
  const mobileSlots = slotsByDay.get(selectedDay) ?? [];
  const activeMobileDay = DAYS_OF_WEEK.find((d) => d.value === selectedDay);

  const renderSlotCard = (slot: TimetableSlotDto, compact = false) => {
    const subj = subjectMap.get(slot.subjectId);
    return (
      <div
        key={slot.id}
        className="group relative overflow-hidden rounded-control border bg-background/80 p-3 transition-all duration-150 hover:border-primary/40 hover:shadow-orbit-sm"
      >
        <div
          className="absolute inset-y-0 left-0 w-1"
          style={{ backgroundColor: subj?.color ?? '#4F46E5' }}
        />
        <div className="pl-2">
          <div className="flex items-start justify-between gap-1.5">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                {subj?.code ?? 'Class'}
              </p>
              <p
                className={cn(
                  'font-semibold leading-snug',
                  compact ? 'line-clamp-2 text-xs' : 'truncate text-sm',
                )}
              >
                {subj?.name ?? 'Lecture'}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-0.5">
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                aria-label={`Edit ${subj?.code ?? 'class'} slot`}
                onClick={() => {
                  setEditingSlot(slot);
                  setSlotModalOpen(true);
                }}
              >
                <Pencil className="h-3 w-3" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                aria-label={`Delete ${subj?.code ?? 'class'} slot`}
                onClick={() => setSlotToDelete(slot)}
              >
                <Trash2 className="h-3 w-3 text-red-700 dark:text-destructive" />
              </Button>
            </div>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1 font-mono font-medium text-foreground tabular-nums">
              <Clock className="h-3 w-3 text-primary" />
              {slot.startTime}–{slot.endTime}
            </span>
            <Badge variant="secondary" className="px-1.5 py-0 text-[10px] capitalize">
              {slot.type ?? 'lecture'}
            </Badge>
            {slot.room && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3" />
                {slot.room}
              </span>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Weekly Rhythm"
        title="Timetable & Exams"
        description="View your weekly lecture grid, exam countdowns, and subject study-hour targets."
        actions={
          <>
            <Button
              variant="outline"
              onClick={() => {
                setEditingExam(null);
                setExamModalOpen(true);
              }}
            >
              <GraduationCap className="h-4 w-4" />
              Add Exam
            </Button>
            <Button
              variant="gradient"
              onClick={() => {
                setEditingSlot(null);
                setDefaultDay(todayDow);
                setSlotModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Add Class Slot
            </Button>
          </>
        }
      />

      {/* Weekly Timetable Section */}
      <SectionCard
        title="Weekly Timetable"
        description={`Organized by weekday (${timeZone}). Today is highlighted automatically.`}
      >
        <div className="space-y-4 lg:hidden">
          <div
            role="tablist"
            aria-label="Select weekday"
            className="grid grid-cols-7 gap-1 rounded-control border bg-muted/50 p-1"
          >
            {DAYS_OF_WEEK.map((day) => {
              const count = slotsByDay.get(day.value)?.length ?? 0;
              const isSelected = selectedDay === day.value;
              const isToday = day.value === todayDow;
              return (
                <button
                  key={day.value}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedDay(day.value)}
                  className={cn(
                    'flex flex-col items-center justify-center gap-0.5 rounded-[9px] py-2 text-xs font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                    isSelected
                      ? 'bg-card text-foreground shadow-orbit-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <span>{day.short}</span>
                  <span
                    className={cn(
                      'h-1.5 w-1.5 rounded-full',
                      isToday
                        ? 'bg-primary'
                        : count > 0
                          ? 'bg-teal-brand/70'
                          : 'bg-transparent',
                    )}
                  />
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h3 className="font-display text-base font-semibold">{activeMobileDay?.label}</h3>
              {selectedDay === todayDow && <Badge>Today</Badge>}
            </div>
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setEditingSlot(null);
                setDefaultDay(selectedDay);
                setSlotModalOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              Add slot
            </Button>
          </div>

          {mobileSlots.length === 0 ? (
            <EmptyState
              icon={CalendarClock}
              title={`No classes on ${activeMobileDay?.label ?? 'this day'}`}
              description="Add a lecture or lab slot for this day, or switch tabs to inspect the rest of your week."
              action={
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setEditingSlot(null);
                    setDefaultDay(selectedDay);
                    setSlotModalOpen(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Class for {activeMobileDay?.short}
                </Button>
              }
            />
          ) : (
            <div className="space-y-2.5">
              {mobileSlots.map((slot) => renderSlotCard(slot, false))}
            </div>
          )}
        </div>

        <div
          className={cn(
            'hidden gap-3 lg:grid',
            sundayHasSlots ? 'lg:grid-cols-7' : 'lg:grid-cols-6',
          )}
        >
          {desktopDays.map((day) => {
            const slots = slotsByDay.get(day.value) ?? [];
            const isToday = day.value === todayDow;

            return (
              <div
                key={day.value}
                className={cn(
                  'flex min-h-[260px] flex-col rounded-card border bg-muted/35 p-3 transition-colors',
                  isToday && 'border-primary/50 bg-primary/[0.04]',
                )}
              >
                <div className="mb-3 flex items-center justify-between gap-1 border-b pb-2.5">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <h3 className="truncate font-display text-sm font-semibold">
                      {day.short}
                    </h3>
                    {isToday && <Badge className="px-2 py-0 text-[10px]">Today</Badge>}
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 shrink-0"
                    aria-label={`Add class on ${day.label}`}
                    onClick={() => {
                      setEditingSlot(null);
                      setDefaultDay(day.value);
                      setSlotModalOpen(true);
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </div>

                {slots.length === 0 ? (
                  <div className="flex flex-1 flex-col items-center justify-center rounded-control border border-dashed bg-card/40 p-3 text-center">
                    <p className="text-[11px] text-muted-foreground">No classes</p>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingSlot(null);
                        setDefaultDay(day.value);
                        setSlotModalOpen(true);
                      }}
                      className="mt-1.5 text-[11px] font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
                    >
                      + Add
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {slots.map((slot) => renderSlotCard(slot, true))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </SectionCard>

      {/* Exams & Study Targets */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <SectionCard
          title="Exam Dates & Countdowns"
          description="Quizzes, midsems, and endsems prioritized by Plan My Day."
          action={
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setEditingExam(null);
                setExamModalOpen(true);
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              Add Exam
            </Button>
          }
          className="lg:col-span-7"
        >
          {sortedExams.length === 0 ? (
            <EmptyState
              icon={GraduationCap}
              title="No exams scheduled yet"
              description="Add upcoming quizzes, midsems, or endsems to see live countdown chips and boost planner accuracy."
              action={
                <Button
                  size="sm"
                  onClick={() => {
                    setEditingExam(null);
                    setExamModalOpen(true);
                  }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  Schedule Exam
                </Button>
              }
            />
          ) : (
            <div className="space-y-3">
              {sortedExams.map((exam) => {
                const subj = subjectMap.get(exam.subjectId);
                const countdown = getExamCountdown(exam.date, timeZone);
                const formatted = new Intl.DateTimeFormat('en-IN', {
                  timeZone,
                  month: 'short',
                  day: 'numeric',
                  ...(exam.startTime ? {} : { hour: '2-digit', minute: '2-digit' }),
                }).format(new Date(exam.date));

                return (
                  <div
                    key={exam.id}
                    className={cn(
                      'flex flex-wrap items-center justify-between gap-3 rounded-control border bg-background/70 p-3.5 transition-colors',
                      countdown.isPast && 'opacity-70',
                    )}
                  >
                    <div className="min-w-0 flex-1 space-y-1.5">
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
                        <Badge variant="secondary" className="uppercase">
                          {exam.type}
                        </Badge>
                        <Badge variant={countdown.variant} className="tabular-nums">
                          {countdown.label}
                        </Badge>
                      </div>
                      <p className="truncate font-semibold">{exam.title}</p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {formatted}
                        {exam.startTime ? ` · ${exam.startTime}` : ''}
                        {exam.weightage !== undefined ? ` · Weightage ${exam.weightage}%` : ''}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Edit ${exam.title}`}
                        onClick={() => {
                          setEditingExam(exam);
                          setExamModalOpen(true);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete ${exam.title}`}
                        onClick={() => setExamToDelete(exam)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-red-700 dark:text-destructive" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </SectionCard>

        <SectionCard
          title="Weekly Study Targets"
          description="Adjust target hours per week for each subject."
          action={<Target className="h-4 w-4 text-primary" />}
          className="lg:col-span-5"
          contentClassName="space-y-3"
        >
          {subjects.map((subj) => (
            <div
              key={subj.id}
              className="flex items-center justify-between gap-3 rounded-control border bg-background/70 p-3"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className="h-3 w-3 shrink-0 rounded-full"
                  style={{ backgroundColor: subj.color }}
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{subj.name}</p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {subj.code} · Difficulty {subj.difficulty}/5
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  aria-label={`Decrease weekly target for ${subj.name}`}
                  disabled={subj.weeklyStudyTargetHours <= 0.5 || adjustTargetMutation.isPending}
                  onClick={() =>
                    adjustTargetMutation.mutate({
                      id: subj.id,
                      hours: Math.max(0.5, subj.weeklyStudyTargetHours - 0.5),
                    })
                  }
                >
                  <Minus className="h-3.5 w-3.5" />
                </Button>
                <span className="w-14 text-center text-sm font-semibold tabular-nums">
                  {subj.weeklyStudyTargetHours}h/wk
                </span>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8"
                  aria-label={`Increase weekly target for ${subj.name}`}
                  disabled={subj.weeklyStudyTargetHours >= 40 || adjustTargetMutation.isPending}
                  onClick={() =>
                    adjustTargetMutation.mutate({
                      id: subj.id,
                      hours: Math.min(40, subj.weeklyStudyTargetHours + 0.5),
                    })
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>
          ))}
        </SectionCard>
      </div>

      <TimetableSlotDialog
        open={slotModalOpen}
        onClose={() => setSlotModalOpen(false)}
        subjects={subjects}
        editingSlot={editingSlot}
        defaultDay={defaultDay}
      />

      <ExamFormDialog
        open={examModalOpen}
        onClose={() => setExamModalOpen(false)}
        subjects={subjects}
        editingExam={editingExam}
      />

      <ConfirmDialog
        open={Boolean(slotToDelete)}
        onClose={() => setSlotToDelete(null)}
        onConfirm={() => {
          if (slotToDelete) deleteSlotMutation.mutate(slotToDelete.id);
        }}
        title="Remove class slot?"
        description={
          slotToDelete
            ? `Remove the ${slotToDelete.startTime}–${slotToDelete.endTime} class slot from your weekly timetable?`
            : 'Remove this class slot?'
        }
        confirmLabel="Remove Slot"
        isPending={deleteSlotMutation.isPending}
      />

      <ConfirmDialog
        open={Boolean(examToDelete)}
        onClose={() => setExamToDelete(null)}
        onConfirm={() => {
          if (examToDelete) deleteExamMutation.mutate(examToDelete.id);
        }}
        title={examToDelete ? `Delete "${examToDelete.title}"?` : 'Delete exam?'}
        description="This removes the exam date from your countdowns and Plan My Day urgency scoring."
        confirmLabel="Delete Exam"
        isPending={deleteExamMutation.isPending}
      />
    </div>
  );
}
