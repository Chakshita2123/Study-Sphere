import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarClock,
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
import { deleteExamApi, examKeys, listExamsApi } from '../api/exams.api';
import { listSubjectsApi, subjectKeys, updateSubjectApi } from '../api/subjects.api';
import { deleteTimetableSlotApi, listTimetableApi, timetableKeys } from '../api/timetable.api';
import { ExamFormDialog } from '../components/timetable/ExamFormDialog';
import { DAYS_OF_WEEK, TimetableSlotDialog } from '../components/timetable/TimetableSlotDialog';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { EmptyState } from '../components/ui/empty-state';
import { CardSkeleton } from '../components/ui/skeleton';
import { useToast } from '../components/ui/toast';
import { useAuth } from '../context/AuthContext';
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

  const [slotModalOpen, setSlotModalOpen] = useState(false);
  const [editingSlot, setEditingSlot] = useState<TimetableSlotDto | null>(null);
  const [defaultDay, setDefaultDay] = useState<0 | 1 | 2 | 3 | 4 | 5 | 6>(1);

  const [examModalOpen, setExamModalOpen] = useState(false);
  const [editingExam, setEditingExam] = useState<ExamDto | null>(null);

  const timeZone = user?.timezone || 'Asia/Kolkata';
  const todayDow = getTodayDayOfWeek(timeZone);

  const subjectsQuery = useQuery({ queryKey: subjectKeys.all, queryFn: listSubjectsApi });
  const timetableQuery = useQuery({ queryKey: timetableKeys.all, queryFn: listTimetableApi });
  const examsQuery = useQuery({ queryKey: examKeys.all, queryFn: listExamsApi });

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
    return map;
  }, [timetableQuery.data]);

  const deleteSlotMutation = useMutation({
    mutationFn: deleteTimetableSlotApi,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: timetableKeys.all });
      toast({ variant: 'success', title: 'Class slot deleted' });
    },
    onError: (err) =>
      toast({
        variant: 'error',
        title: 'Delete failed',
        description: err instanceof ApiClientError ? err.message : 'Try again.',
      }),
  });

  const deleteExamMutation = useMutation({
    mutationFn: deleteExamApi,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: examKeys.all });
      toast({ variant: 'success', title: 'Exam deleted' });
    },
    onError: (err) =>
      toast({
        variant: 'error',
        title: 'Delete failed',
        description: err instanceof ApiClientError ? err.message : 'Try again.',
      }),
  });

  const adjustTargetMutation = useMutation({
    mutationFn: ({ id, hours }: { id: string; hours: number }) =>
      updateSubjectApi(id, { weeklyStudyTargetHours: hours }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: subjectKeys.all });
      toast({ variant: 'success', title: 'Weekly study target updated' });
    },
  });

  const subjects = subjectsQuery.data ?? [];
  const exams = examsQuery.data ?? [];

  const getExamCountdown = (isoDate: string) => {
    const nowKey = new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date());
    const examKey = new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date(isoDate));
    const [ny = 1970, nm = 1, nd = 1] = nowKey.split('-').map(Number);
    const [ey = 1970, em = 1, ed = 1] = examKey.split('-').map(Number);
    const diffDays = Math.round(
      (Date.UTC(ey, em - 1, ed) - Date.UTC(ny, nm - 1, nd)) / 86_400_000,
    );
    if (diffDays < 0) return { label: 'Completed', variant: 'secondary' as const };
    if (diffDays === 0) return { label: 'Today', variant: 'destructive' as const };
    if (diffDays <= 3) return { label: `In ${diffDays}d`, variant: 'destructive' as const };
    if (diffDays <= 10) return { label: `In ${diffDays}d`, variant: 'warning' as const };
    return { label: `In ${diffDays}d`, variant: 'default' as const };
  };

  if (subjectsQuery.isLoading || timetableQuery.isLoading || examsQuery.isLoading) {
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
        icon={CalendarClock}
        title="Add your subjects first"
        description="Your weekly timetable and exam calendar link directly to your subjects."
        action={
          <Link to="/attendance">
            <Button>Go to Subjects & Attendance</Button>
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Timetable, Exams & Targets</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Manage your weekly class schedule, upcoming exams, and weekly study-hour goals.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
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
            onClick={() => {
              setEditingSlot(null);
              setDefaultDay(todayDow);
              setSlotModalOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Add Class Slot
          </Button>
        </div>
      </div>

      {/* Weekly Timetable Grid */}
      <section className="space-y-3">
        <h3 className="text-base font-semibold">Weekly Timetable</h3>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {DAYS_OF_WEEK.map((day) => {
            const slots = slotsByDay.get(day.value) ?? [];
            const isToday = day.value === todayDow;
            if (day.value === 0 && slots.length === 0) return null;

            return (
              <Card
                key={day.value}
                className={cn(isToday && 'border-primary/60 ring-1 ring-primary/20')}
              >
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
                  <div className="flex items-center gap-2">
                    <CardTitle className="text-base">{day.label}</CardTitle>
                    {isToday && <Badge>Today</Badge>}
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setEditingSlot(null);
                      setDefaultDay(day.value);
                      setSlotModalOpen(true);
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {slots.length === 0 ? (
                    <p className="py-4 text-center text-xs text-muted-foreground">
                      No classes scheduled
                    </p>
                  ) : (
                    slots.map((slot) => {
                      const subj = subjectMap.get(slot.subjectId);
                      return (
                        <div
                          key={slot.id}
                          className="flex items-start justify-between gap-2 rounded-xl border bg-background p-3"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex items-center gap-2">
                              <span
                                className="h-2.5 w-2.5 shrink-0 rounded-full"
                                style={{ backgroundColor: subj?.color ?? '#6366f1' }}
                              />
                              <p className="truncate text-sm font-semibold">
                                {subj ? `${subj.code} · ${subj.name}` : 'Subject'}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                              <span className="font-mono">
                                {slot.startTime}–{slot.endTime}
                              </span>
                              {slot.room && (
                                <span className="inline-flex items-center gap-1">
                                  <MapPin className="h-3 w-3" />
                                  {slot.room}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-0.5">
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label="Edit slot"
                              onClick={() => {
                                setEditingSlot(slot);
                                setSlotModalOpen(true);
                              }}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label="Delete slot"
                              onClick={() => deleteSlotMutation.mutate(slot.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-destructive" />
                            </Button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      {/* Exams & Study Targets */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Exam Dates</CardTitle>
              <CardDescription>
                Quizzes, midsems, and endsems prioritized by Plan My Day.
              </CardDescription>
            </div>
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
          </CardHeader>
          <CardContent>
            {exams.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No exams scheduled yet. Add quizzes or midsems to boost planner accuracy.
              </p>
            ) : (
              <div className="space-y-3">
                {exams.map((exam) => {
                  const subj = subjectMap.get(exam.subjectId);
                  const countdown = getExamCountdown(exam.date);
                  const formatted = new Intl.DateTimeFormat('en-IN', {
                    timeZone,
                    month: 'short',
                    day: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  }).format(new Date(exam.date));

                  return (
                    <div
                      key={exam.id}
                      className="flex items-center justify-between gap-3 rounded-xl border bg-background p-3.5"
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
                          <Badge variant="secondary" className="uppercase">
                            {exam.type}
                          </Badge>
                          <Badge variant={countdown.variant}>{countdown.label}</Badge>
                        </div>
                        <p className="truncate font-semibold">{exam.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatted} · Weightage {exam.weightage}%
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="Edit exam"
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
                          aria-label="Delete exam"
                          onClick={() => deleteExamMutation.mutate(exam.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2">
              <Target className="h-4 w-4 text-primary" />
              <CardTitle>Weekly Study Targets</CardTitle>
            </div>
            <CardDescription>
              Adjust target hours per week for each subject.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {subjects.map((subj) => (
              <div
                key={subj.id}
                className="flex items-center justify-between gap-3 rounded-xl border bg-background p-3"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className="h-3 w-3 shrink-0 rounded-full"
                    style={{ backgroundColor: subj.color }}
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{subj.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {subj.code} · Difficulty {subj.difficulty}/5
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label="Decrease target"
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
                    aria-label="Increase target"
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
          </CardContent>
        </Card>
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
    </div>
  );
}
