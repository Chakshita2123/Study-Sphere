import { useMemo, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarClock,
  Check,
  CheckCircle2,
  GraduationCap,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import type {
  ExamDto,
  SubjectDto,
  TimetableSlotDto,
  TimetableSlotType,
} from '@shared/types/domain';
import { attendanceKeys } from '../../api/attendance.api';
import { updateProfileApi } from '../../api/auth.api';
import { ApiClientError } from '../../api/client';
import { dashboardKeys } from '../../api/dashboard.api';
import { createExamApi, deleteExamApi, examKeys } from '../../api/exams.api';
import { createSubjectApi, subjectKeys } from '../../api/subjects.api';
import {
  createTimetableSlotApi,
  deleteTimetableSlotApi,
  timetableKeys,
} from '../../api/timetable.api';
import { useAuth } from '../../context/AuthContext';
import { markOnboardingLocallyDone } from '../../lib/onboarding';
import { cn } from '../../lib/utils';
import { DAYS_OF_WEEK } from '../timetable/TimetableSlotDialog';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Card, CardContent } from '../ui/card';
import { Input, Label, Select } from '../ui/input';
import { useToast } from '../ui/toast';
import { useSampleDataMutations } from './useSampleData';

const SUBJECT_COLORS = [
  '#4F46E5',
  '#0EA5E9',
  '#14B8A6',
  '#8B5CF6',
  '#F59E0B',
  '#EC4899',
  '#10B981',
];

const STEPS = [
  { id: 1, title: 'Profile', icon: UserCheck },
  { id: 2, title: 'Subjects', icon: BookOpen },
  { id: 3, title: 'Timetable', icon: CalendarClock },
  { id: 4, title: 'Exams', icon: GraduationCap },
  { id: 5, title: 'Done', icon: CheckCircle2 },
] as const;

const profileStepSchema = z.object({
  college: z.string().trim().max(120),
  semester: z.string().trim().max(40),
  defaultAttendanceTarget: z.number().min(1, 'Min 1%').max(100, 'Max 100%'),
  dailyStudyTargetHours: z.number().min(0.5, 'Min 0.5h').max(16, 'Max 16h'),
});

type ProfileStepValues = z.infer<typeof profileStepSchema>;

const timetableStepSchema = z
  .object({
    subjectId: z.string().min(1, 'Select a subject'),
    dayOfWeek: z.number().int().min(0).max(6),
    startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Invalid start time'),
    endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Invalid end time'),
    room: z.string().trim().max(60),
    type: z.enum(['lecture', 'lab', 'tutorial']),
  })
  .refine((data) => data.endTime > data.startTime, {
    message: 'End time must be after start time',
    path: ['endTime'],
  });

type TimetableStepValues = z.infer<typeof timetableStepSchema>;

const examStepSchema = z.object({
  subjectId: z.string().min(1, 'Select a subject'),
  title: z.string().trim().min(1, 'Exam title is required').max(120),
  dateLocal: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Exam date is required'),
  startTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Invalid time')
    .or(z.literal('')),
  type: z.enum(['quiz', 'midsem', 'endsem']),
  weightage: z
    .string()
    .trim()
    .refine((v) => v === '' || (!Number.isNaN(Number(v)) && Number(v) >= 0 && Number(v) <= 100), {
      message: 'Weightage must be 0–100',
    }),
});

type ExamStepValues = z.infer<typeof examStepSchema>;

interface DraftSubjectRow {
  key: string;
  name: string;
  code: string;
  difficulty: 1 | 2 | 3 | 4 | 5;
}

function createDraftRow(index: number): DraftSubjectRow {
  return {
    key: `row-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`,
    name: '',
    code: '',
    difficulty: 3,
  };
}

function defaultExamDateInput(): string {
  const date = new Date(Date.now() + 7 * 86_400_000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

interface OnboardingWizardProps {
  onComplete: () => void;
}

export function OnboardingWizard({ onComplete }: OnboardingWizardProps) {
  const { user, setUser } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [step, setStep] = useState<number>(1);
  const [isFinishing, setIsFinishing] = useState(false);

  // Step 2 state
  const [createdSubjects, setCreatedSubjects] = useState<SubjectDto[]>([]);
  const [subjectRows, setSubjectRows] = useState<DraftSubjectRow[]>(() => [
    createDraftRow(0),
    createDraftRow(1),
  ]);
  const [subjectStepError, setSubjectStepError] = useState<string | null>(null);
  const [isSavingSubjects, setIsSavingSubjects] = useState(false);

  // Step 3 & 4 state
  const [createdSlots, setCreatedSlots] = useState<TimetableSlotDto[]>([]);
  const [createdExams, setCreatedExams] = useState<ExamDto[]>([]);

  const { loadMutation } = useSampleDataMutations(onComplete);

  const subjectMap = useMemo(
    () => new Map(createdSubjects.map((s) => [s.id, s])),
    [createdSubjects],
  );

  // Step 1 form
  const profileForm = useForm<ProfileStepValues>({
    resolver: zodResolver(profileStepSchema),
    defaultValues: {
      college: user?.college ?? '',
      semester: user?.semester ?? '',
      defaultAttendanceTarget: user?.defaultAttendanceTarget ?? 75,
      dailyStudyTargetHours: user?.dailyStudyTargetHours ?? 4,
    },
  });

  // Step 3 form (reusing TimetableSlotDialog schema & defaults)
  const timetableForm = useForm<TimetableStepValues>({
    resolver: zodResolver(timetableStepSchema),
    defaultValues: {
      subjectId: '',
      dayOfWeek: 1,
      startTime: '09:00',
      endTime: '10:00',
      room: '',
      type: 'lecture',
    },
  });

  // Step 4 form (reusing ExamFormDialog schema & defaults)
  const examForm = useForm<ExamStepValues>({
    resolver: zodResolver(examStepSchema),
    defaultValues: {
      subjectId: '',
      title: '',
      dateLocal: defaultExamDateInput(),
      startTime: '',
      type: 'midsem',
      weightage: '25',
    },
  });

  const finishOnboarding = async () => {
    setIsFinishing(true);
    if (user) {
      markOnboardingLocallyDone(user.id);
      try {
        const updated = await updateProfileApi({ onboardingCompleted: true });
        setUser(updated);
      } catch {
        // Non-fatal: local storage keeps onboarding dismissed
      }
    }
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
      queryClient.invalidateQueries({ queryKey: subjectKeys.all }),
      queryClient.invalidateQueries({ queryKey: attendanceKeys.all }),
      queryClient.invalidateQueries({ queryKey: timetableKeys.all }),
      queryClient.invalidateQueries({ queryKey: examKeys.all }),
    ]);
    setIsFinishing(false);
    onComplete();
  };

  const profileMutation = useMutation({
    mutationFn: (values: ProfileStepValues) =>
      updateProfileApi({
        college: values.college,
        semester: values.semester,
        defaultAttendanceTarget: values.defaultAttendanceTarget,
        dailyStudyTargetHours: values.dailyStudyTargetHours,
      }),
    onSuccess: (updated) => {
      setUser(updated);
      setStep(2);
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not save profile',
        description: error instanceof ApiClientError ? error.message : 'Please check your input.',
      });
    },
  });

  const handleSaveSubjectsAndContinue = async () => {
    setSubjectStepError(null);

    const nonEmptyRows = subjectRows.filter(
      (r) => r.name.trim().length > 0 || r.code.trim().length > 0,
    );

    if (nonEmptyRows.length === 0) {
      if (createdSubjects.length > 0) {
        if (!timetableForm.getValues('subjectId')) {
          timetableForm.setValue('subjectId', createdSubjects[0]!.id);
        }
        if (!examForm.getValues('subjectId')) {
          examForm.setValue('subjectId', createdSubjects[0]!.id);
        }
        setStep(3);
        return;
      }
      setSubjectStepError('Add at least one subject with a name and code, or click Skip for now.');
      return;
    }

    for (const row of nonEmptyRows) {
      if (!row.name.trim() || !row.code.trim()) {
        setSubjectStepError('Every filled subject row needs both a subject name and a code.');
        return;
      }
    }

    const seenCodes = new Set(createdSubjects.map((s) => s.code.toUpperCase()));
    for (const row of nonEmptyRows) {
      const code = row.code.trim().toUpperCase();
      if (seenCodes.has(code)) {
        setSubjectStepError(`Duplicate subject code "${code}". Each subject needs a unique code.`);
        return;
      }
      seenCodes.add(code);
    }

    setIsSavingSubjects(true);
    const newlyCreated: SubjectDto[] = [];
    const targetPct = profileForm.getValues('defaultAttendanceTarget') || 75;

    try {
      for (let i = 0; i < nonEmptyRows.length; i += 1) {
        const row = nonEmptyRows[i]!;
        const color =
          SUBJECT_COLORS[(createdSubjects.length + i) % SUBJECT_COLORS.length] ?? '#4F46E5';
        const created = await createSubjectApi({
          name: row.name.trim(),
          code: row.code.trim().toUpperCase(),
          color,
          difficulty: row.difficulty,
          attendanceTarget: targetPct,
          weeklyStudyTargetHours: 4,
        });
        newlyCreated.push(created);
      }

      const nextSubjects = [...createdSubjects, ...newlyCreated];
      setCreatedSubjects(nextSubjects);
      setSubjectRows([createDraftRow(0)]);
      if (nextSubjects[0]) {
        timetableForm.setValue('subjectId', nextSubjects[0].id);
        examForm.setValue('subjectId', nextSubjects[0].id);
      }
      void queryClient.invalidateQueries({ queryKey: subjectKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      toast({
        variant: 'success',
        title: `Added ${newlyCreated.length} subject${newlyCreated.length === 1 ? '' : 's'}`,
      });
      setStep(3);
    } catch (error) {
      if (newlyCreated.length > 0) {
        setCreatedSubjects((prev) => [...prev, ...newlyCreated]);
      }
      setSubjectStepError(
        error instanceof ApiClientError ? error.message : 'Could not save subjects. Try again.',
      );
    } finally {
      setIsSavingSubjects(false);
    }
  };

  const addClassMutation = useMutation({
    mutationFn: (values: TimetableStepValues) =>
      createTimetableSlotApi({
        subjectId: values.subjectId,
        dayOfWeek: values.dayOfWeek as 0 | 1 | 2 | 3 | 4 | 5 | 6,
        startTime: values.startTime,
        endTime: values.endTime,
        room: values.room || undefined,
        type: values.type as TimetableSlotType,
      }),
    onSuccess: (created) => {
      setCreatedSlots((prev) => [...prev, created]);
      timetableForm.reset({
        ...timetableForm.getValues(),
        room: '',
      });
      void queryClient.invalidateQueries({ queryKey: timetableKeys.all });
      toast({ variant: 'success', title: 'Class added to timetable' });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not add class',
        description: error instanceof ApiClientError ? error.message : 'Check for time overlap.',
      });
    },
  });

  const removeSlotMutation = useMutation({
    mutationFn: deleteTimetableSlotApi,
    onSuccess: (_res, id) => {
      setCreatedSlots((prev) => prev.filter((s) => s.id !== id));
      void queryClient.invalidateQueries({ queryKey: timetableKeys.all });
    },
  });

  const addExamMutation = useMutation({
    mutationFn: (values: ExamStepValues) => {
      const timePart = values.startTime || '09:00';
      return createExamApi({
        subjectId: values.subjectId,
        title: values.title,
        date: new Date(`${values.dateLocal}T${timePart}:00`).toISOString(),
        startTime: values.startTime || undefined,
        type: values.type,
        weightage: values.weightage === '' ? undefined : Number(values.weightage),
      });
    },
    onSuccess: (created) => {
      setCreatedExams((prev) => [...prev, created]);
      examForm.reset({
        ...examForm.getValues(),
        title: '',
      });
      void queryClient.invalidateQueries({ queryKey: examKeys.all });
      toast({ variant: 'success', title: 'Exam added' });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not add exam',
        description: error instanceof ApiClientError ? error.message : 'Please try again.',
      });
    },
  });

  const removeExamMutation = useMutation({
    mutationFn: deleteExamApi,
    onSuccess: (_res, id) => {
      setCreatedExams((prev) => prev.filter((e) => e.id !== id));
      void queryClient.invalidateQueries({ queryKey: examKeys.all });
    },
  });

  const progressPct = Math.round((step / STEPS.length) * 100);
  const firstName = user?.name?.split(' ')[0] || 'there';

  return (
    <div className="mx-auto max-w-3xl space-y-6 py-2">
      {/* Header + Progress Indicator */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wider text-primary">
              Quick Setup · Step {step} of {STEPS.length}
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold tracking-tight sm:text-3xl">
              Welcome to StudySphere, {firstName}
            </h1>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isFinishing || loadMutation.isPending}
            onClick={() => void finishOnboarding()}
          >
            {isFinishing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            Skip for now
          </Button>
        </div>

        <div className="space-y-2">
          <div
            role="progressbar"
            aria-valuenow={progressPct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`Onboarding progress: step ${step} of ${STEPS.length}`}
            className="h-2 w-full overflow-hidden rounded-full bg-muted"
          >
            <div
              className="h-full rounded-full bg-orbit-gradient transition-all duration-300 ease-orbit"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <ol className="grid grid-cols-5 gap-1.5 sm:gap-2">
            {STEPS.map((item) => {
              const Icon = item.icon;
              const isDone = step > item.id;
              const isCurrent = step === item.id;
              return (
                <li
                  key={item.id}
                  className={cn(
                    'flex items-center justify-center gap-1.5 rounded-control border px-2 py-1.5 text-xs font-medium transition-colors',
                    isCurrent && 'border-primary bg-primary/10 text-primary',
                    isDone && 'border-success/30 bg-success/10 text-emerald-700 dark:text-success',
                    !isCurrent && !isDone && 'bg-card/60 text-muted-foreground',
                  )}
                >
                  {isDone ? <Check className="h-3.5 w-3.5 shrink-0" /> : <Icon className="h-3.5 w-3.5 shrink-0" />}
                  <span className="hidden truncate sm:inline">{item.title}</span>
                </li>
              );
            })}
          </ol>
        </div>
      </div>

      {/* Step Card */}
      <Card className="shadow-orbit-md">
        <CardContent className="p-4 sm:p-6">
          {/* STEP 1: PROFILE + SAMPLE DATA */}
          {step === 1 && (
            <div className="space-y-6">
              <div className="flex flex-col gap-3 rounded-card border border-primary/25 bg-primary/[0.06] p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="brand" className="gap-1">
                      <Sparkles className="h-3 w-3" />
                      Sample Data
                    </Badge>
                    <span className="text-sm font-semibold text-foreground">
                      Explore with realistic semester data
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Creates 5 sample subjects, timetable, assignments, exams, and attendance for
                    your account only. Clear it anytime from Profile.
                  </p>
                </div>

                <Button
                  type="button"
                  variant="gradient"
                  disabled={loadMutation.isPending}
                  onClick={() => loadMutation.mutate()}
                  className="shrink-0"
                >
                  {loadMutation.isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  {loadMutation.isPending ? 'Loading...' : 'Load sample data'}
                </Button>
              </div>

              <form
                onSubmit={profileForm.handleSubmit((v) => profileMutation.mutate(v))}
                className="space-y-4"
              >
                <div>
                  <h2 className="font-display text-lg font-semibold">Your academic profile</h2>
                  <p className="text-xs text-muted-foreground">
                    Set your semester details and default targets for attendance and daily focus.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="ob-college">College / University</Label>
                    <Input
                      id="ob-college"
                      placeholder="e.g., Chitkara University"
                      {...profileForm.register('college')}
                    />
                  </div>

                  <div>
                    <Label htmlFor="ob-semester">Semester</Label>
                    <Input
                      id="ob-semester"
                      placeholder="e.g., Semester 5"
                      {...profileForm.register('semester')}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="ob-attendance">Attendance Target (%)</Label>
                    <Input
                      id="ob-attendance"
                      type="number"
                      min={1}
                      max={100}
                      className="tabular-nums"
                      {...profileForm.register('defaultAttendanceTarget', { valueAsNumber: true })}
                    />
                    {profileForm.formState.errors.defaultAttendanceTarget && (
                      <p className="mt-1 text-xs text-red-700 dark:text-destructive">
                        {profileForm.formState.errors.defaultAttendanceTarget.message}
                      </p>
                    )}
                  </div>

                  <div>
                    <Label htmlFor="ob-study">Daily Study Target (hours)</Label>
                    <Input
                      id="ob-study"
                      type="number"
                      step="0.5"
                      min={0.5}
                      max={16}
                      className="tabular-nums"
                      {...profileForm.register('dailyStudyTargetHours', { valueAsNumber: true })}
                    />
                    {profileForm.formState.errors.dailyStudyTargetHours && (
                      <p className="mt-1 text-xs text-red-700 dark:text-destructive">
                        {profileForm.formState.errors.dailyStudyTargetHours.message}
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void finishOnboarding()}
                  >
                    Skip for now
                  </Button>
                  <Button type="submit" variant="gradient" disabled={profileMutation.isPending}>
                    {profileMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                    Save &amp; Continue
                    <ArrowRight className="h-4 w-4" />
                  </Button>
                </div>
              </form>
            </div>
          )}

          {/* STEP 2: SUBJECTS */}
          {step === 2 && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-lg font-semibold">Add your subjects</h2>
                <p className="text-xs text-muted-foreground">
                  Add your current courses with their code and difficulty. You can edit or add more
                  later.
                </p>
              </div>

              {createdSubjects.length > 0 && (
                <div className="space-y-2 rounded-control border bg-muted/40 p-3">
                  <p className="text-xs font-semibold text-muted-foreground">
                    Saved in this setup ({createdSubjects.length})
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {createdSubjects.map((s) => (
                      <Badge key={s.id} variant="secondary" className="gap-1.5">
                        <span
                          className="h-2 w-2 rounded-full"
                          style={{ backgroundColor: s.color }}
                        />
                        {s.code} · {s.name}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              <div className="space-y-3">
                {subjectRows.map((row, idx) => (
                  <div
                    key={row.key}
                    className="grid grid-cols-1 gap-3 rounded-control border bg-background/60 p-3 sm:grid-cols-12 sm:items-end"
                  >
                    <div className="sm:col-span-5">
                      <Label htmlFor={`ob-subj-name-${row.key}`}>Subject Name</Label>
                      <Input
                        id={`ob-subj-name-${row.key}`}
                        placeholder="e.g., Data Structures"
                        value={row.name}
                        onChange={(e) =>
                          setSubjectRows((prev) =>
                            prev.map((item) =>
                              item.key === row.key ? { ...item, name: e.target.value } : item,
                            ),
                          )
                        }
                      />
                    </div>

                    <div className="sm:col-span-3">
                      <Label htmlFor={`ob-subj-code-${row.key}`}>Code</Label>
                      <Input
                        id={`ob-subj-code-${row.key}`}
                        placeholder="CS201"
                        className="uppercase"
                        value={row.code}
                        onChange={(e) =>
                          setSubjectRows((prev) =>
                            prev.map((item) =>
                              item.key === row.key ? { ...item, code: e.target.value } : item,
                            ),
                          )
                        }
                      />
                    </div>

                    <div className="sm:col-span-3">
                      <Label htmlFor={`ob-subj-diff-${row.key}`}>Difficulty</Label>
                      <Select
                        id={`ob-subj-diff-${row.key}`}
                        value={row.difficulty}
                        onChange={(e) =>
                          setSubjectRows((prev) =>
                            prev.map((item) =>
                              item.key === row.key
                                ? {
                                    ...item,
                                    difficulty: Number(e.target.value) as 1 | 2 | 3 | 4 | 5,
                                  }
                                : item,
                            ),
                          )
                        }
                      >
                        <option value={1}>1 — Very Easy</option>
                        <option value={2}>2 — Easy</option>
                        <option value={3}>3 — Moderate</option>
                        <option value={4}>4 — Hard</option>
                        <option value={5}>5 — Very Hard</option>
                      </Select>
                    </div>

                    <div className="flex justify-end sm:col-span-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={subjectRows.length === 1}
                        aria-label={`Remove subject row ${idx + 1}`}
                        onClick={() =>
                          setSubjectRows((prev) => prev.filter((item) => item.key !== row.key))
                        }
                      >
                        <Trash2 className="h-4 w-4 text-muted-foreground" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSubjectRows((prev) => [...prev, createDraftRow(prev.length)])}
              >
                <Plus className="h-4 w-4" />
                Add another subject
              </Button>

              {subjectStepError && (
                <p role="alert" className="text-xs text-red-700 dark:text-destructive">
                  {subjectStepError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                <div className="flex items-center gap-2">
                  <Button type="button" variant="outline" onClick={() => setStep(1)}>
                    <ArrowLeft className="h-4 w-4" />
                    Back
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void finishOnboarding()}
                  >
                    Skip for now
                  </Button>
                </div>

                <Button
                  type="button"
                  variant="gradient"
                  disabled={isSavingSubjects}
                  onClick={() => void handleSaveSubjectsAndContinue()}
                >
                  {isSavingSubjects && <Loader2 className="h-4 w-4 animate-spin" />}
                  Save &amp; Continue
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}

          {/* STEP 3: WEEKLY TIMETABLE */}
          {step === 3 && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-lg font-semibold">Weekly timetable</h2>
                <p className="text-xs text-muted-foreground">
                  Add recurring lectures, labs, or tutorials so Plan My Day packs around your
                  classes.
                </p>
              </div>

              {createdSubjects.length === 0 ? (
                <div className="rounded-control border border-dashed p-5 text-center">
                  <p className="text-sm text-muted-foreground">
                    Add at least one subject first to schedule classes.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mt-3"
                    onClick={() => setStep(2)}
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to Subjects
                  </Button>
                </div>
              ) : (
                <>
                  <form
                    onSubmit={timetableForm.handleSubmit((v) => addClassMutation.mutate(v))}
                    className="space-y-4 rounded-control border bg-background/60 p-4"
                  >
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <Label htmlFor="ob-tt-subject">Subject</Label>
                        <Select id="ob-tt-subject" {...timetableForm.register('subjectId')}>
                          {createdSubjects.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.code} — {s.name}
                            </option>
                          ))}
                        </Select>
                      </div>

                      <div>
                        <Label htmlFor="ob-tt-day">Day of Week</Label>
                        <Select
                          id="ob-tt-day"
                          {...timetableForm.register('dayOfWeek', { valueAsNumber: true })}
                        >
                          {DAYS_OF_WEEK.map((d) => (
                            <option key={d.value} value={d.value}>
                              {d.label}
                            </option>
                          ))}
                        </Select>
                      </div>

                      <div>
                        <Label htmlFor="ob-tt-type">Class Type</Label>
                        <Select id="ob-tt-type" {...timetableForm.register('type')}>
                          <option value="lecture">Lecture</option>
                          <option value="lab">Lab</option>
                          <option value="tutorial">Tutorial</option>
                        </Select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                      <div>
                        <Label htmlFor="ob-tt-start">Start Time</Label>
                        <Input
                          id="ob-tt-start"
                          type="time"
                          {...timetableForm.register('startTime')}
                        />
                      </div>

                      <div>
                        <Label htmlFor="ob-tt-end">End Time</Label>
                        <Input
                          id="ob-tt-end"
                          type="time"
                          {...timetableForm.register('endTime')}
                        />
                        {timetableForm.formState.errors.endTime && (
                          <p className="mt-1 text-xs text-red-700 dark:text-destructive">
                            {timetableForm.formState.errors.endTime.message}
                          </p>
                        )}
                      </div>

                      <div className="col-span-2 sm:col-span-1">
                        <Label htmlFor="ob-tt-room">Room (optional)</Label>
                        <Input
                          id="ob-tt-room"
                          placeholder="e.g., LH-204"
                          {...timetableForm.register('room')}
                        />
                      </div>
                    </div>

                    <Button
                      type="submit"
                      variant="outline"
                      size="sm"
                      disabled={addClassMutation.isPending}
                    >
                      {addClassMutation.isPending ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Plus className="h-3.5 w-3.5" />
                      )}
                      Add Class
                    </Button>
                  </form>

                  {createdSlots.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-muted-foreground">
                        Added classes ({createdSlots.length})
                      </p>
                      <div className="space-y-2">
                        {createdSlots.map((slot) => {
                          const subj = subjectMap.get(slot.subjectId);
                          const dayLabel =
                            DAYS_OF_WEEK.find((d) => d.value === slot.dayOfWeek)?.short ?? '';
                          return (
                            <div
                              key={slot.id}
                              className="flex items-center justify-between gap-2 rounded-control border bg-card px-3 py-2 text-xs"
                            >
                              <div className="flex min-w-0 flex-wrap items-center gap-2">
                                <Badge variant="secondary">{dayLabel}</Badge>
                                <span className="font-semibold">{subj?.code ?? 'Subject'}</span>
                                <span className="font-mono text-muted-foreground tabular-nums">
                                  {slot.startTime}–{slot.endTime}
                                </span>
                                {slot.room && (
                                  <span className="text-muted-foreground">· {slot.room}</span>
                                )}
                              </div>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-label="Remove class"
                                disabled={removeSlotMutation.isPending}
                                onClick={() => removeSlotMutation.mutate(slot.id)}
                              >
                                <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
                              </Button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                <div className="flex items-center gap-2">
                  <Button type="button" variant="outline" onClick={() => setStep(2)}>
                    <ArrowLeft className="h-4 w-4" />
                    Back
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void finishOnboarding()}
                  >
                    Skip for now
                  </Button>
                </div>

                <Button type="button" variant="gradient" onClick={() => setStep(4)}>
                  Continue
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}

          {/* STEP 4: EXAMS (OPTIONAL) */}
          {step === 4 && (
            <div className="space-y-5">
              <div>
                <h2 className="font-display text-lg font-semibold">Upcoming exams (optional)</h2>
                <p className="text-xs text-muted-foreground">
                  Add quizzes, midsems, or endsems so deadlines and revision blocks rank higher.
                </p>
              </div>

              {createdSubjects.length === 0 ? (
                <div className="rounded-control border border-dashed p-5 text-center">
                  <p className="text-sm text-muted-foreground">
                    Add at least one subject first to schedule exams.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="mt-3"
                    onClick={() => setStep(2)}
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Back to Subjects
                  </Button>
                </div>
              ) : (
                <>
                  <form
                    onSubmit={examForm.handleSubmit((v) => addExamMutation.mutate(v))}
                    className="space-y-4 rounded-control border bg-background/60 p-4"
                  >
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <Label htmlFor="ob-ex-subject">Subject</Label>
                        <Select id="ob-ex-subject" {...examForm.register('subjectId')}>
                          {createdSubjects.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.code} — {s.name}
                            </option>
                          ))}
                        </Select>
                      </div>

                      <div>
                        <Label htmlFor="ob-ex-title">Exam Title</Label>
                        <Input
                          id="ob-ex-title"
                          placeholder="e.g., Mid-Semester Exam"
                          {...examForm.register('title')}
                        />
                        {examForm.formState.errors.title && (
                          <p className="mt-1 text-xs text-red-700 dark:text-destructive">
                            {examForm.formState.errors.title.message}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div>
                        <Label htmlFor="ob-ex-date">Date</Label>
                        <Input id="ob-ex-date" type="date" {...examForm.register('dateLocal')} />
                      </div>

                      <div>
                        <Label htmlFor="ob-ex-time">Time (optional)</Label>
                        <Input id="ob-ex-time" type="time" {...examForm.register('startTime')} />
                      </div>

                      <div>
                        <Label htmlFor="ob-ex-type">Type</Label>
                        <Select id="ob-ex-type" {...examForm.register('type')}>
                          <option value="quiz">Quiz</option>
                          <option value="midsem">Midsem</option>
                          <option value="endsem">Endsem</option>
                        </Select>
                      </div>

                      <div>
                        <Label htmlFor="ob-ex-weight">Weightage %</Label>
                        <Input
                          id="ob-ex-weight"
                          type="number"
                          min={0}
                          max={100}
                          placeholder="25"
                          {...examForm.register('weightage')}
                        />
                      </div>
                    </div>

                    <Button
                      type="submit"
                      variant="outline"
                      size="sm"
                      disabled={addExamMutation.isPending}
                    >
                      {addExamMutation.isPending ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Plus className="h-3.5 w-3.5" />
                      )}
                      Add Exam
                    </Button>
                  </form>

                  {createdExams.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-muted-foreground">
                        Scheduled exams ({createdExams.length})
                      </p>
                      <div className="space-y-2">
                        {createdExams.map((exam) => {
                          const subj = subjectMap.get(exam.subjectId);
                          return (
                            <div
                              key={exam.id}
                              className="flex items-center justify-between gap-2 rounded-control border bg-card px-3 py-2 text-xs"
                            >
                              <div className="flex min-w-0 flex-wrap items-center gap-2">
                                <Badge variant="secondary" className="uppercase">
                                  {exam.type}
                                </Badge>
                                <span className="font-semibold">{subj?.code ?? 'Subject'}</span>
                                <span className="truncate">{exam.title}</span>
                              </div>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon"
                                aria-label={`Remove ${exam.title}`}
                                disabled={removeExamMutation.isPending}
                                onClick={() => removeExamMutation.mutate(exam.id)}
                              >
                                <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
                              </Button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                <div className="flex items-center gap-2">
                  <Button type="button" variant="outline" onClick={() => setStep(3)}>
                    <ArrowLeft className="h-4 w-4" />
                    Back
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void finishOnboarding()}
                  >
                    Skip for now
                  </Button>
                </div>

                <Button type="button" variant="gradient" onClick={() => setStep(5)}>
                  Continue
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}

          {/* STEP 5: DONE */}
          {step === 5 && (
            <div className="space-y-6 py-2 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-success/15 text-emerald-700 dark:text-success">
                <CheckCircle2 className="h-6 w-6" />
              </div>

              <div className="space-y-1.5">
                <h2 className="font-display text-xl font-bold">You&apos;re all set!</h2>
                <p className="mx-auto max-w-md text-sm text-muted-foreground">
                  Your StudySphere workspace is ready. Here is what we configured for your orbit:
                </p>
              </div>

              <div className="mx-auto grid max-w-lg grid-cols-1 gap-3 text-left sm:grid-cols-3">
                <div className="rounded-control border bg-background/70 p-3">
                  <p className="text-xs text-muted-foreground">Subjects</p>
                  <p className="mt-0.5 font-display text-xl font-bold tabular-nums">
                    {createdSubjects.length}
                  </p>
                </div>
                <div className="rounded-control border bg-background/70 p-3">
                  <p className="text-xs text-muted-foreground">Classes</p>
                  <p className="mt-0.5 font-display text-xl font-bold tabular-nums">
                    {createdSlots.length}
                  </p>
                </div>
                <div className="rounded-control border bg-background/70 p-3">
                  <p className="text-xs text-muted-foreground">Exams</p>
                  <p className="mt-0.5 font-display text-xl font-bold tabular-nums">
                    {createdExams.length}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 border-t pt-5">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isFinishing}
                  onClick={() => void finishOnboarding()}
                >
                  Skip for now
                </Button>
                <Button
                  type="button"
                  variant="gradient"
                  size="lg"
                  disabled={isFinishing}
                  onClick={() => void finishOnboarding()}
                >
                  {isFinishing && <Loader2 className="h-4 w-4 animate-spin" />}
                  Go to Dashboard
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
