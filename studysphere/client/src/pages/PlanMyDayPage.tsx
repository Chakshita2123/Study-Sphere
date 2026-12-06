import { useEffect, useMemo, useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  Flame,
  HelpCircle,
  History,
  Info,
  Loader2,
  Moon,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Sun,
  Timer,
  Wand2,
  XCircle,
  Zap,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import type { StudyBlockStatus, StudyMood, StudyPlanDto, SubjectDto } from '@shared/types/domain';
import { ApiClientError } from '../api/client';
import { dashboardKeys } from '../api/dashboard.api';
import {
  generatePlanApi,
  getTodayPlanApi,
  listPlansApi,
  planKeys,
  replanDayApi,
  updatePlanBlockStatusApi,
} from '../api/plans.api';
import { sessionKeys } from '../api/sessions.api';
import { listSubjectsApi, subjectKeys } from '../api/subjects.api';
import { LoadSampleDataAction } from '../components/onboarding/useSampleData';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { EmptyState } from '../components/ui/empty-state';
import { ErrorState } from '../components/ui/error-state';
import { Input, Label, Textarea } from '../components/ui/input';
import { PageHeader } from '../components/ui/page-header';
import { SectionCard } from '../components/ui/section-card';
import { SkeletonCard } from '../components/ui/skeleton-card';
import { useToast } from '../components/ui/toast';
import { useAuth } from '../context/AuthContext';
import { usePomodoro } from '../context/PomodoroContext';
import { cn } from '../lib/utils';

const MOOD_CHIPS: Array<{
  id: StudyMood;
  label: string;
  hint: string;
  icon: typeof Zap;
}> = [
  {
    id: 'energetic',
    label: 'Energetic',
    hint: 'Up to 90m blocks · hardest tasks first',
    icon: Zap,
  },
  {
    id: 'normal',
    label: 'Normal',
    hint: 'Balanced 60m blocks & steady breaks',
    icon: Sun,
  },
  {
    id: 'tired',
    label: 'Tired',
    hint: 'Shorter max 45m blocks · lighter tasks first',
    icon: Moon,
  },
];

const GENERATION_STEPS = [
  'Scoring tasks...',
  'Building schedule...',
  'Asking AI for adjustments...',
];

const planInputSchema = z.object({
  availableHours: z.number().min(0.5, 'At least 0.5 hours').max(16, 'Max 16 hours'),
  userNote: z.string().trim().max(320),
  startTime: z.string(),
});

type PlanFormValues = z.infer<typeof planInputSchema>;

function getScoreTone(score: number): { label: string; className: string } {
  if (score >= 75) {
    return {
      label: `Priority ${score}`,
      className: 'border-destructive/25 bg-destructive/10 text-red-700 dark:text-destructive',
    };
  }
  if (score >= 45) {
    return {
      label: `Priority ${score}`,
      className: 'border-warning/30 bg-warning/15 text-amber-800 dark:text-warning',
    };
  }
  return {
    label: `Priority ${score}`,
    className: 'border-info/25 bg-info/10 text-sky-700 dark:text-info',
  };
}

export function PlanMyDayPage() {
  const { user } = useAuth();
  const { startFocusFromPlanBlock } = usePomodoro();
  const { toast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [mood, setMood] = useState<StudyMood>('normal');
  const [replanNote, setReplanNote] = useState('');
  const [expandedReasons, setExpandedReasons] = useState<Record<string, boolean>>({});
  const [loadingStepIdx, setLoadingStepIdx] = useState(0);
  const [historyPage, setHistoryPage] = useState(1);
  const hasSyncedInitialPlanRef = useRef(false);

  const subjectsQuery = useQuery({ queryKey: subjectKeys.all, queryFn: listSubjectsApi });
  const todayPlanQuery = useQuery({ queryKey: planKeys.today, queryFn: getTodayPlanApi });
  const planHistoryQuery = useQuery({
    queryKey: planKeys.history(historyPage),
    queryFn: () => listPlansApi(historyPage, 5),
  });

  const subjectMap = useMemo(() => {
    const map = new Map<string, SubjectDto>();
    for (const s of subjectsQuery.data ?? []) map.set(s.id, s);
    return map;
  }, [subjectsQuery.data]);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<PlanFormValues>({
    resolver: zodResolver(planInputSchema),
    defaultValues: {
      availableHours: user?.dailyStudyTargetHours ?? 4,
      userNote: '',
      startTime: '',
    },
  });

  const hoursWatch = watch('availableHours');
  const clampedHours = Number.isFinite(hoursWatch)
    ? Math.min(16, Math.max(0.5, hoursWatch))
    : 4;

  useEffect(() => {
    const existing = todayPlanQuery.data;
    if (!existing || hasSyncedInitialPlanRef.current) return;
    hasSyncedInitialPlanRef.current = true;
    if (existing.mood) setMood(existing.mood);
    setValue('availableHours', existing.availableHours);
  }, [todayPlanQuery.data, setValue]);

  const generateMutation = useMutation({
    mutationFn: (values: PlanFormValues) => {
      const trimmedNote = values.userNote.trim();
      return generatePlanApi({
        availableHours: values.availableHours,
        mood,
        note: trimmedNote || undefined,
        startTime: values.startTime || undefined,
      });
    },
    onSuccess: (plan) => {
      queryClient.setQueryData(planKeys.today, plan);
      void queryClient.invalidateQueries({ queryKey: planKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      setExpandedReasons({});
      const isFallback = plan.aiStatus === 'fallback' || plan.usedFallback;
      toast({
        variant: isFallback ? 'info' : 'success',
        title: "Today's plan ready",
        description: isFallback
          ? 'Built locally with deterministic scoring (AI fallback active).'
          : 'Tasks scored and adjusted with AI for your focus state.',
      });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Could not generate plan',
        description: err instanceof ApiClientError ? err.message : 'Please try again.',
      });
    },
  });

  useEffect(() => {
    if (!generateMutation.isPending) {
      setLoadingStepIdx(0);
      return;
    }
    setLoadingStepIdx(0);
    const t1 = window.setTimeout(() => setLoadingStepIdx(1), 850);
    const t2 = window.setTimeout(() => setLoadingStepIdx(2), 1850);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [generateMutation.isPending]);

  const blockStatusMutation = useMutation({
    mutationFn: ({
      planId,
      blockId,
      status,
    }: {
      planId: string;
      blockId: string;
      status: StudyBlockStatus;
    }) => updatePlanBlockStatusApi(planId, blockId, status),
    onMutate: async ({ blockId, status }) => {
      await queryClient.cancelQueries({ queryKey: planKeys.today });
      const previousPlan = queryClient.getQueryData<StudyPlanDto | null>(planKeys.today);

      if (previousPlan) {
        queryClient.setQueryData<StudyPlanDto>(planKeys.today, {
          ...previousPlan,
          blocks: previousPlan.blocks.map((b) =>
            b.blockId === blockId ? { ...b, status } : b,
          ),
        });
      }

      return { previousPlan };
    },
    onError: (err, _vars, context) => {
      if (context?.previousPlan !== undefined) {
        queryClient.setQueryData(planKeys.today, context.previousPlan);
      }
      toast({
        variant: 'error',
        title: 'Update failed',
        description: err instanceof ApiClientError ? err.message : 'Try again.',
      });
    },
    onSuccess: (plan, vars) => {
      queryClient.setQueryData(planKeys.today, plan);
      if (vars.status === 'done') {
        toast({
          variant: 'success',
          title: 'Block completed',
          description: 'Focus minutes logged to your Productivity tracker.',
        });
      } else if (vars.status === 'missed') {
        toast({
          variant: 'info',
          title: 'Block marked missed',
          description: 'Tap Re-plan Rest of Day to adjust your remaining schedule.',
        });
      } else {
        toast({
          variant: 'info',
          title: 'Block reset to pending',
        });
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: planKeys.all });
      void queryClient.invalidateQueries({ queryKey: sessionKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
    },
  });

  const replanMutation = useMutation({
    mutationFn: (planId: string) =>
      replanDayApi(planId, {
        mood,
        note: replanNote.trim() || undefined,
      }),
    onSuccess: (plan) => {
      queryClient.setQueryData(planKeys.today, plan);
      void queryClient.invalidateQueries({ queryKey: planKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      setReplanNote('');
      const isFallback = plan.aiStatus === 'fallback' || plan.usedFallback;
      toast({
        variant: isFallback ? 'info' : 'success',
        title: 'Schedule re-planned',
        description: 'Remaining tasks have been packed from the current time.',
      });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Re-plan failed',
        description: err instanceof ApiClientError ? err.message : 'Try again.',
      });
    },
  });

  const subjects = subjectsQuery.data ?? [];
  const plan = todayPlanQuery.data ?? null;
  const historyItems = planHistoryQuery.data?.data ?? [];
  const historyMeta = planHistoryQuery.data?.meta;

  const stats = useMemo(() => {
    if (!plan) {
      return {
        totalStudy: 0,
        doneStudy: 0,
        missedCount: 0,
        plannedMinutes: 0,
        loggedMinutes: 0,
        progressPct: 0,
      };
    }
    const studyBlocks = plan.blocks.filter((b) => b.type === 'study');
    const doneBlocks = studyBlocks.filter((b) => b.status === 'done');
    const plannedMinutes = studyBlocks.reduce((sum, b) => sum + b.durationMinutes, 0);
    const loggedMinutes = doneBlocks.reduce((sum, b) => sum + b.durationMinutes, 0);
    const progressPct =
      studyBlocks.length === 0 ? 0 : Math.round((doneBlocks.length / studyBlocks.length) * 100);

    return {
      totalStudy: studyBlocks.length,
      doneStudy: doneBlocks.length,
      missedCount: studyBlocks.filter((b) => b.status === 'missed').length,
      plannedMinutes,
      loggedMinutes,
      progressPct,
    };
  }, [plan]);

  const toggleReason = (blockId: string) => {
    setExpandedReasons((prev) => ({ ...prev, [blockId]: !prev[blockId] }));
  };

  if (subjectsQuery.isLoading || todayPlanQuery.isLoading) {
    return (
      <div className="space-y-6">
        <SkeletonCard lines={3} />
        <SkeletonCard lines={4} />
      </div>
    );
  }

  if (subjectsQuery.isError || todayPlanQuery.isError) {
    return (
      <ErrorState
        title="Could not load Plan My Day"
        description="Unable to reach your subjects or today's schedule."
        onRetry={() => {
          void subjectsQuery.refetch();
          void todayPlanQuery.refetch();
        }}
      />
    );
  }

  if (subjects.length === 0) {
    return (
      <EmptyState
        icon={Wand2}
        title="Add a subject to generate personalized daily study plans."
        action={
          <Link to="/attendance">
            <Button variant="gradient">Add your first subject</Button>
          </Link>
        }
        secondaryAction={<LoadSampleDataAction />}
      />
    );
  }

  return (
    <div className="space-y-7">
      <PageHeader
        eyebrow="Signature Hybrid Scheduler"
        title="Plan My Day"
        description="Your day orbits around what matters most: deterministic urgency scoring paired with AI pacing."
      />

      {/* Top Control Panel */}
      <SectionCard
        title="Configure Today's Orbit"
        description="Pick your available hours, current energy level, and any constraints."
        action={
          <Badge variant="brand" className="gap-1">
            <Sparkles className="h-3 w-3" />
            Hybrid AI
          </Badge>
        }
      >
        <form
          onSubmit={handleSubmit((v) => generateMutation.mutate(v))}
          className="space-y-5"
        >
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Available Hours Slider + Numeric Input */}
            <div className="space-y-2.5 lg:col-span-5">
              <div className="flex items-center justify-between">
                <Label htmlFor="plan-hours-range" className="mb-0">
                  Available Study Hours
                </Label>
                <div className="flex items-center gap-2">
                  <Input
                    id="plan-hours"
                    type="number"
                    step="0.5"
                    min={0.5}
                    max={16}
                    aria-label="Available study hours numeric input"
                    className="h-8 w-20 text-center font-display text-sm font-bold tabular-nums"
                    {...register('availableHours', { valueAsNumber: true })}
                  />
                  <span className="text-xs font-medium text-muted-foreground">hrs</span>
                </div>
              </div>

              <input
                id="plan-hours-range"
                type="range"
                min={0.5}
                max={12}
                step={0.5}
                value={Math.min(12, clampedHours)}
                onChange={(e) =>
                  setValue('availableHours', Number(e.target.value), { shouldValidate: true })
                }
                aria-label="Available study hours slider"
                className="w-full cursor-pointer accent-primary"
              />

              <div className="flex justify-between text-[11px] text-muted-foreground tabular-nums">
                <span>0.5h</span>
                <span>3h</span>
                <span>6h</span>
                <span>9h</span>
                <span>12h+</span>
              </div>

              {errors.availableHours && (
                <p className="text-xs text-red-700 dark:text-destructive">
                  {errors.availableHours.message}
                </p>
              )}
            </div>

            {/* Mood Chips */}
            <div className="space-y-2.5 lg:col-span-7">
              <Label className="mb-0">How are you feeling right now?</Label>
              <div
                role="radiogroup"
                aria-label="Current energy mood"
                className="grid grid-cols-1 gap-3 sm:grid-cols-3"
              >
                {MOOD_CHIPS.map((chip) => {
                  const Icon = chip.icon;
                  const active = mood === chip.id;
                  return (
                    <button
                      key={chip.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      onClick={() => setMood(chip.id)}
                      className={cn(
                        'flex items-center gap-3 rounded-card border p-3.5 text-left transition-all duration-150 ease-orbit focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50',
                        active
                          ? 'border-primary bg-primary/10 shadow-orbit-sm'
                          : 'bg-background/60 hover:bg-muted/70',
                      )}
                    >
                      <span
                        className={cn(
                          'flex h-9 w-9 shrink-0 items-center justify-center rounded-control',
                          active
                            ? 'bg-orbit-gradient text-white'
                            : 'bg-muted text-muted-foreground',
                        )}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-foreground">
                          {chip.label}
                        </span>
                        <span className="block text-[11px] leading-snug text-muted-foreground">
                          {chip.hint}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Free-text Note + Start Time + Generate CTA */}
          <div className="grid grid-cols-1 gap-4 border-t pt-4 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-6">
              <Label htmlFor="plan-note">
                Free-text note <span className="text-muted-foreground">(optional)</span>
              </Label>
              <Textarea
                id="plan-note"
                rows={1}
                placeholder="e.g., Focus on DBMS B+ Trees before my 4 PM lab, keep evening light..."
                className="min-h-[40px] py-2"
                {...register('userNote')}
              />
              {errors.userNote && (
                <p className="mt-1 text-xs text-red-700 dark:text-destructive">
                  {errors.userNote.message}
                </p>
              )}
            </div>

            <div className="lg:col-span-3">
              <Label htmlFor="plan-start">
                Start time <span className="text-muted-foreground">(optional)</span>
              </Label>
              <Input id="plan-start" type="time" {...register('startTime')} />
              <p className="mt-1 text-[11px] text-muted-foreground">
                Blank = next 15-min slot
              </p>
            </div>

            <div className="lg:col-span-3 lg:pt-[26px]">
              <Button
                type="submit"
                variant="gradient"
                className="w-full"
                disabled={generateMutation.isPending}
              >
                {generateMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {GENERATION_STEPS[loadingStepIdx]}
                  </>
                ) : (
                  <>
                    <Wand2 className="h-4 w-4" />
                    {plan ? 'Regenerate Plan' : 'Generate Plan'}
                  </>
                )}
              </Button>
            </div>
          </div>
        </form>

        {/* Multi-step Generation Progress Indicator */}
        {generateMutation.isPending && (
          <div
            role="status"
            aria-live="polite"
            className="mt-5 rounded-card border border-primary/25 bg-primary/[0.04] p-4"
          >
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {GENERATION_STEPS.map((step, idx) => {
                const isDone = idx < loadingStepIdx;
                const isCurrent = idx === loadingStepIdx;
                return (
                  <div
                    key={step}
                    className={cn(
                      'flex items-center gap-2.5 rounded-control border px-3 py-2 text-xs font-medium transition-all duration-200',
                      isCurrent && 'border-primary/40 bg-card text-foreground shadow-orbit-sm',
                      isDone && 'border-success/30 bg-success/10 text-emerald-700 dark:text-success',
                      !isCurrent && !isDone && 'bg-background/50 text-muted-foreground opacity-70',
                    )}
                  >
                    {isDone ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0" />
                    ) : isCurrent ? (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" />
                    ) : (
                      <span className="h-2 w-2 shrink-0 rounded-full bg-muted-foreground/40" />
                    )}
                    <span>{step}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </SectionCard>

      {/* Schedule Section */}
      {!plan ? (
        <EmptyState
          icon={Sparkles}
          title="Turn today’s deadlines and exams into a time-blocked schedule."
          action={
            <Button
              variant="gradient"
              disabled={generateMutation.isPending}
              onClick={() => handleSubmit((v) => generateMutation.mutate(v))()}
            >
              <Wand2 className="h-4 w-4" />
              Generate today&apos;s plan
            </Button>
          }
        />
      ) : (
        <div className="space-y-5">
          {(plan.aiStatus === 'fallback' || plan.usedFallback) && (
            <div
              role="status"
              className="flex items-start gap-3 rounded-card border border-warning/40 bg-warning/10 p-4 text-sm"
            >
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 dark:text-warning" />
              <div className="space-y-0.5">
                <p className="font-display font-semibold text-amber-900 dark:text-warning">
                  AI is unavailable, showing a smart schedule built from your deadlines and exams
                </p>
                <p className="text-xs leading-relaxed text-amber-800/90 dark:text-muted-foreground">
                  Your deterministic urgency scoring, exam weights, attendance gaps, and timetable
                  windows were still applied cleanly.
                </p>
              </div>
            </div>
          )}

          <Card className="shadow-orbit-md">
            <CardContent className="space-y-4 p-4 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={plan.usedFallback ? 'warning' : 'brand'}>
                    {plan.usedFallback ? 'Deterministic Engine' : 'AI Refined Plan'}
                  </Badge>
                  <span className="font-mono text-xs text-muted-foreground tabular-nums">
                    {plan.dateKey}
                  </span>
                  {stats.missedCount > 0 && (
                    <Badge variant="destructive" className="tabular-nums">
                      {stats.missedCount} missed
                    </Badge>
                  )}
                </div>

                <div className="flex items-center gap-2 text-xs font-semibold tabular-nums">
                  <Flame className="h-4 w-4 text-primary" />
                  <span>
                    {stats.doneStudy}/{stats.totalStudy} blocks · {stats.loggedMinutes}/
                    {stats.plannedMinutes} min ({stats.progressPct}%)
                  </span>
                </div>
              </div>

              <div
                className="h-2.5 w-full overflow-hidden rounded-full bg-muted"
                role="progressbar"
                aria-valuenow={stats.progressPct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`Day progress: ${stats.progressPct}%`}
              >
                <div
                  className="h-full rounded-full bg-orbit-gradient transition-all duration-300 ease-orbit"
                  style={{ width: `${stats.progressPct}%` }}
                />
              </div>

              <p className="text-sm leading-relaxed text-foreground">{plan.summary}</p>

              {plan.userNote && (
                <p className="rounded-control border bg-background/70 px-3.5 py-2 text-xs text-muted-foreground">
                  <span className="font-semibold text-foreground">Your focus cue:</span>{' '}
                  {plan.userNote}
                </p>
              )}

              <div className="flex flex-col gap-2 rounded-control border bg-muted/40 p-3 sm:flex-row sm:items-center">
                <Input
                  placeholder="Schedule shifted? Add an update (e.g., got delayed 1 hr, keep light)..."
                  aria-label="Re-plan note"
                  value={replanNote}
                  onChange={(e) => setReplanNote(e.target.value)}
                  className="h-9 bg-card text-xs"
                />
                <Button
                  type="button"
                  size="sm"
                  variant={stats.missedCount > 0 ? 'gradient' : 'outline'}
                  disabled={replanMutation.isPending}
                  onClick={() => replanMutation.mutate(plan.id)}
                  className="shrink-0"
                >
                  {replanMutation.isPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  Re-plan Rest of Day
                </Button>
              </div>
            </CardContent>
          </Card>

          {plan.blocks.length === 0 ? (
            <EmptyState
              icon={Info}
              title="No pending tasks fit into today’s free windows."
              action={
                <Link to="/assignments">
                  <Button variant="outline">Add an assignment</Button>
                </Link>
              }
            />
          ) : (
            <div className="relative space-y-4">
              {plan.blocks.map((block, index) => {
                const subj = block.subjectId ? subjectMap.get(block.subjectId) : undefined;
                const isBreak = block.type === 'break';
                const isDone = block.status === 'done';
                const isMissed = block.status === 'missed';
                const isReasonOpen = Boolean(expandedReasons[block.blockId]);
                const scoreMeta = getScoreTone(block.score);
                const isLast = index === plan.blocks.length - 1;

                return (
                  <div key={block.blockId} className="relative flex gap-3 sm:gap-5">
                    <div className="hidden w-24 shrink-0 pt-3 text-right font-mono text-xs tabular-nums sm:block">
                      <p className="font-semibold text-foreground">{block.startTime}</p>
                      <p className="text-[11px] text-muted-foreground">{block.endTime}</p>
                    </div>

                    <div className="relative flex flex-col items-center pt-3.5">
                      <span
                        aria-hidden="true"
                        className={cn(
                          'z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition-all duration-200',
                          isDone
                            ? 'scale-105 border-success bg-success text-white'
                            : isMissed
                              ? 'border-destructive bg-destructive/15 text-red-700 dark:text-destructive'
                              : isBreak
                                ? 'border-border bg-muted text-muted-foreground'
                                : 'border-card bg-card shadow-orbit-sm ring-2 ring-primary/25',
                        )}
                      >
                        {isDone ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : isMissed ? (
                          <XCircle className="h-3.5 w-3.5" />
                        ) : isBreak ? (
                          <Coffee className="h-3 w-3" />
                        ) : (
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: subj?.color ?? '#4F46E5' }}
                          />
                        )}
                      </span>
                      {!isLast && (
                        <span
                          aria-hidden="true"
                          className="mt-1 w-px flex-1 bg-border"
                        />
                      )}
                    </div>

                    <Card
                      className={cn(
                        'min-w-0 flex-1 overflow-hidden transition-all duration-200 ease-orbit',
                        isBreak && 'border-dashed bg-muted/35',
                        isDone && 'border-success/40 bg-success/[0.04]',
                        isMissed && 'border-destructive/40 bg-destructive/[0.04]',
                        !isBreak && !isDone && !isMissed && 'hover:shadow-orbit-md',
                      )}
                    >
                      <CardContent className="space-y-3 p-4 sm:p-5">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0 flex-1 space-y-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1 rounded-full border bg-background px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums sm:hidden">
                                <Clock className="h-3 w-3 text-primary" />
                                {block.startTime}–{block.endTime}
                              </span>

                              {subj && (
                                <span className="inline-flex items-center gap-1.5 rounded-full border bg-background px-2.5 py-0.5 text-xs font-semibold">
                                  <span
                                    className="h-2 w-2 rounded-full"
                                    style={{ backgroundColor: subj.color }}
                                  />
                                  {subj.code}
                                </span>
                              )}

                              <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground tabular-nums">
                                {block.durationMinutes} min
                              </span>

                              {!isBreak && block.score > 0 && (
                                <span
                                  className={cn(
                                    'inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums',
                                    scoreMeta.className,
                                  )}
                                >
                                  {scoreMeta.label}
                                </span>
                              )}

                              {!isBreak && block.reason && (
                                <button
                                  type="button"
                                  aria-expanded={isReasonOpen}
                                  onClick={() => toggleReason(block.blockId)}
                                  className={cn(
                                    'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                                    isReasonOpen
                                      ? 'border-primary/40 bg-primary/10 text-primary'
                                      : 'bg-background text-muted-foreground hover:border-primary/35 hover:text-foreground',
                                  )}
                                >
                                  <Sparkles className="h-3 w-3" />
                                  Why this?
                                  <ChevronDown
                                    className={cn(
                                      'h-3 w-3 transition-transform duration-200',
                                      isReasonOpen && 'rotate-180',
                                    )}
                                  />
                                </button>
                              )}

                              {isDone && <Badge variant="success">Done</Badge>}
                              {isMissed && <Badge variant="destructive">Missed</Badge>}
                            </div>

                            <h3 className="font-display text-base font-semibold leading-snug">
                              <span
                                className={cn(
                                  'orbit-strike',
                                  isDone && 'orbit-strike-done text-muted-foreground',
                                )}
                              >
                                {block.title}
                              </span>
                            </h3>
                          </div>

                          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                            {!isDone && !isBreak && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  startFocusFromPlanBlock({
                                    subjectId: block.subjectId,
                                    durationMinutes: block.durationMinutes,
                                    note: block.title,
                                    planId: plan.id,
                                    blockId: block.blockId,
                                    blockTitle: block.title,
                                  });
                                  navigate('/productivity#focus-timer');
                                }}
                              >
                                <Timer className="h-3.5 w-3.5 text-primary" />
                                Start focus
                              </Button>
                            )}

                            {!isDone && !isBreak && block.taskRef === 'revision' && (
                              <Link
                                to={`/assistant?tab=quiz${
                                  block.subjectId ? `&subjectId=${block.subjectId}` : ''
                                }&topic=${encodeURIComponent(block.title)}`}
                              >
                                <Button size="sm" variant="outline">
                                  <HelpCircle className="h-3.5 w-3.5" />
                                  Quiz me
                                </Button>
                              </Link>
                            )}

                            {!isDone && (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={blockStatusMutation.isPending}
                                onClick={() =>
                                  blockStatusMutation.mutate({
                                    planId: plan.id,
                                    blockId: block.blockId,
                                    status: 'done',
                                  })
                                }
                                className="border-success/35 text-emerald-700 hover:bg-success/10 dark:text-success"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                Done
                              </Button>
                            )}

                            {!isMissed && !isBreak && (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={blockStatusMutation.isPending}
                                onClick={() =>
                                  blockStatusMutation.mutate({
                                    planId: plan.id,
                                    blockId: block.blockId,
                                    status: 'missed',
                                  })
                                }
                                className="border-destructive/35 text-red-700 hover:bg-destructive/10 dark:text-destructive"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                Missed
                              </Button>
                            )}

                            {(isDone || isMissed) && (
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={blockStatusMutation.isPending}
                                onClick={() =>
                                  blockStatusMutation.mutate({
                                    planId: plan.id,
                                    blockId: block.blockId,
                                    status: 'pending',
                                  })
                                }
                                aria-label="Reset block to pending"
                                title="Reset to pending"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>
                        </div>

                        {isReasonOpen && block.reason && (
                          <div className="space-y-2 rounded-control border border-primary/20 bg-primary/[0.04] px-3.5 py-2.5 text-xs leading-relaxed text-foreground">
                            <p>
                              <span className="font-semibold text-primary">Why this: </span>
                              {block.reason}
                            </p>
                            {block.scoreBreakdown && (
                              <div className="flex flex-wrap gap-1.5 pt-0.5 text-[11px] tabular-nums">
                                <Badge variant="secondary">
                                  Deadline {block.scoreBreakdown.deadlineUrgency}
                                </Badge>
                                <Badge variant="secondary">
                                  Exam {block.scoreBreakdown.examProximityWeight}
                                </Badge>
                                <Badge variant="secondary">
                                  Priority {block.scoreBreakdown.priority}
                                </Badge>
                                <Badge variant="secondary">
                                  Difficulty {block.scoreBreakdown.subjectDifficulty}
                                </Badge>
                                <Badge variant="secondary">
                                  Attendance {block.scoreBreakdown.attendanceRisk}
                                </Badge>
                                <Badge variant="secondary">
                                  Effort {block.scoreBreakdown.remainingEffort}
                                </Badge>
                              </div>
                            )}
                          </div>
                        )}

                        {isBreak && block.reason && (
                          <p className="text-xs text-muted-foreground">{block.reason}</p>
                        )}

                        {isMissed && (
                          <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-destructive/25 bg-card/80 px-3 py-2 text-xs">
                            <span className="text-muted-foreground">
                              Missed this block? Re-pack remaining tasks from right now.
                            </span>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={replanMutation.isPending}
                              onClick={() => replanMutation.mutate(plan.id)}
                            >
                              {replanMutation.isPending ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <RefreshCw className="h-3.5 w-3.5" />
                              )}
                              Re-plan Rest of Day
                            </Button>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </div>
                );
              })}
            </div>
          )}

          {(plan.unscheduled?.length ?? 0) > 0 && (
            <SectionCard
              title={`Unscheduled Tasks (${plan.unscheduled.length})`}
              description="Tasks that did not fit into today's available hours or timetable windows."
            >
              <div className="space-y-2.5">
                {plan.unscheduled.map((item, idx) => {
                  const subj = item.subjectId ? subjectMap.get(item.subjectId) : undefined;
                  return (
                    <div
                      key={`${item.title}-${idx}`}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-control border bg-background/60 p-3.5 sm:p-4"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: subj?.color ?? '#6B7084' }}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-foreground">
                            {item.title}
                          </p>
                          <p className="text-xs text-muted-foreground">{item.reason}</p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2 tabular-nums">
                        <Badge variant="secondary">{item.remainingMinutes} min</Badge>
                        <Badge variant="outline">Score {item.score}</Badge>
                      </div>
                    </div>
                  );
                })}
              </div>
            </SectionCard>
          )}
        </div>
      )}

      {/* Recent Plan History */}
      <SectionCard
        title="Plan History"
        description="Previous daily plans and completion rates."
        action={<History className="h-4 w-4 text-primary" />}
      >
        {planHistoryQuery.isLoading ? (
          <SkeletonCard lines={3} />
        ) : planHistoryQuery.isError ? (
          <ErrorState
            title="Could not load plan history"
            description="Unable to fetch your past daily plans right now."
            onRetry={() => void planHistoryQuery.refetch()}
          />
        ) : historyItems.length === 0 ? (
          <p className="py-4 text-center text-xs text-muted-foreground">
            No saved plans yet. Generate today&apos;s plan above to start tracking daily adherence.
          </p>
        ) : (
          <>
            <div className="space-y-2.5">
              {historyItems.map((item) => {
                const studyBlocks = item.blocks.filter((b) => b.type === 'study');
                const doneBlocks = studyBlocks.filter((b) => b.status === 'done');
                const pct =
                  studyBlocks.length === 0
                    ? 0
                    : Math.round((doneBlocks.length / studyBlocks.length) * 100);
                const isFallback = item.aiStatus === 'fallback' || item.usedFallback;

                return (
                  <div
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-control border bg-background/60 p-3.5 sm:p-4"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-foreground tabular-nums">
                          {item.dateKey}
                        </span>
                        <Badge variant={isFallback ? 'warning' : 'secondary'}>
                          {isFallback ? 'Fallback' : 'AI Refined'}
                        </Badge>
                        {item.mood && (
                          <Badge variant="outline" className="capitalize">
                            {item.mood}
                          </Badge>
                        )}
                      </div>
                      <p className="line-clamp-1 text-xs text-muted-foreground">{item.summary}</p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2 text-xs font-semibold tabular-nums">
                      <Badge variant={pct === 100 && studyBlocks.length > 0 ? 'success' : 'secondary'}>
                        {doneBlocks.length}/{studyBlocks.length} blocks ({pct}%)
                      </Badge>
                      <span className="text-muted-foreground">{item.availableHours}h</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {historyMeta && historyMeta.totalPages > 1 && (
              <div className="mt-4 flex items-center justify-between border-t pt-3 text-xs text-muted-foreground">
                <span className="tabular-nums">
                  Page {historyMeta.page} of {historyMeta.totalPages} ({historyMeta.total} plans)
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={historyMeta.page <= 1}
                    onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={historyMeta.page >= historyMeta.totalPages}
                    onClick={() => setHistoryPage((p) => p + 1)}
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
    </div>
  );
}
