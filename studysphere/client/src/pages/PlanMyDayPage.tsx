import { useMemo, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Coffee,
  Loader2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Wand2,
  XCircle,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import type { StudyBlockStatus, SubjectDto } from '@shared/types/domain';
import { ApiClientError } from '../api/client';
import {
  generatePlanApi,
  getTodayPlanApi,
  planKeys,
  replanDayApi,
  updatePlanBlockStatusApi,
} from '../api/plans.api';
import { listSubjectsApi, subjectKeys } from '../api/subjects.api';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { EmptyState } from '../components/ui/empty-state';
import { Input, Label, Textarea } from '../components/ui/input';
import { CardSkeleton } from '../components/ui/skeleton';
import { useToast } from '../components/ui/toast';
import { useAuth } from '../context/AuthContext';
import { cn } from '../lib/utils';

const NOTE_PRESETS = [
  "I'm tired today — keep lighter blocks first",
  'Deep focus mode: tackle hardest deadlines first',
  'Exam coming up — prioritize exam revision',
];

const planInputSchema = z.object({
  availableHours: z.number().min(0.5, 'At least 0.5 hours').max(16, 'Max 16 hours'),
  userNote: z.string().trim().max(400),
  startTime: z.string(),
});

type PlanFormValues = z.infer<typeof planInputSchema>;

export function PlanMyDayPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [replanNote, setReplanNote] = useState('');

  const subjectsQuery = useQuery({ queryKey: subjectKeys.all, queryFn: listSubjectsApi });
  const todayPlanQuery = useQuery({ queryKey: planKeys.today, queryFn: getTodayPlanApi });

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

  const generateMutation = useMutation({
    mutationFn: (values: PlanFormValues) =>
      generatePlanApi({
        availableHours: values.availableHours,
        userNote: values.userNote || undefined,
        startTime: values.startTime || undefined,
      }),
    onSuccess: (plan) => {
      queryClient.setQueryData(planKeys.today, plan);
      toast({
        variant: 'success',
        title: "Today's plan ready",
        description: plan.usedFallback
          ? 'Built using the deterministic scoring engine.'
          : 'Scored deterministically and refined with Gemini.',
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
    onSuccess: (plan, vars) => {
      queryClient.setQueryData(planKeys.today, plan);
      void queryClient.invalidateQueries({ queryKey: ['sessions'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });

      if (vars.status === 'done') {
        toast({
          variant: 'success',
          title: 'Block completed',
          description: 'Study duration logged to your Productivity Tracker.',
        });
      } else if (vars.status === 'missed') {
        toast({
          variant: 'info',
          title: 'Block marked missed',
          description: 'You can click Re-plan Rest of Day to adjust your schedule.',
        });
      }
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Update failed',
        description: err instanceof ApiClientError ? err.message : 'Try again.',
      });
    },
  });

  const replanMutation = useMutation({
    mutationFn: (planId: string) =>
      replanDayApi(planId, {
        userNote: replanNote.trim() || undefined,
      }),
    onSuccess: (plan) => {
      queryClient.setQueryData(planKeys.today, plan);
      setReplanNote('');
      toast({
        variant: 'success',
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

  const stats = useMemo(() => {
    if (!plan) return { totalStudy: 0, doneStudy: 0, missedCount: 0, loggedMinutes: 0 };
    const studyBlocks = plan.blocks.filter((b) => b.type === 'study');
    const doneBlocks = studyBlocks.filter((b) => b.status === 'done');
    return {
      totalStudy: studyBlocks.length,
      doneStudy: doneBlocks.length,
      missedCount: plan.blocks.filter((b) => b.status === 'missed').length,
      loggedMinutes: doneBlocks.reduce((sum, b) => sum + b.durationMinutes, 0),
    };
  }, [plan]);

  if (subjectsQuery.isLoading || todayPlanQuery.isLoading) {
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
        icon={Wand2}
        title="Add your subjects first"
        description="Plan My Day scores deadlines, exam proximity, subject difficulty, and attendance gaps across your subjects."
        action={
          <Link to="/attendance">
            <Button>Go to Subjects & Attendance</Button>
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Plan My Day</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Hybrid academic scheduler: deterministic priority ranking + time-block packing + Gemini
          adaptation.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: Generator Form */}
        <Card className="lg:col-span-4 lg:self-start">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Wand2 className="h-4 w-4 text-primary" />
              Configure Today&apos;s Plan
            </CardTitle>
            <CardDescription>
              Tell StudySphere how much time you have and how you&apos;re feeling.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form
              onSubmit={handleSubmit((v) => generateMutation.mutate(v))}
              className="space-y-4"
            >
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <Label htmlFor="plan-hours" className="mb-0">
                    Available Study Hours
                  </Label>
                  <span className="text-sm font-bold text-primary tabular-nums">
                    {Number.isFinite(hoursWatch) ? `${hoursWatch} hrs` : '—'}
                  </span>
                </div>
                <Input
                  id="plan-hours"
                  type="number"
                  step="0.5"
                  min={0.5}
                  max={16}
                  {...register('availableHours', { valueAsNumber: true })}
                />
                {errors.availableHours && (
                  <p className="mt-1 text-xs text-destructive">{errors.availableHours.message}</p>
                )}
              </div>

              <div>
                <Label htmlFor="plan-start">Start Time (optional)</Label>
                <Input id="plan-start" type="time" {...register('startTime')} />
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Leave blank to start from the next 15-minute slot.
                </p>
              </div>

              <div>
                <Label htmlFor="plan-note">Note for Gemini (optional)</Label>
                <Textarea
                  id="plan-note"
                  placeholder="e.g., I'm tired today, or focus on Operating Systems"
                  {...register('userNote')}
                />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {NOTE_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setValue('userNote', preset)}
                      className="rounded-full border bg-muted/60 px-2.5 py-1 text-[11px] text-muted-foreground transition hover:border-primary hover:text-foreground"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <Button
                type="submit"
                className="w-full"
                disabled={generateMutation.isPending}
              >
                {generateMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Building Your Schedule...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    {plan ? "Regenerate Today's Plan" : 'Generate My Day'}
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Right: Active Schedule */}
        <div className="space-y-4 lg:col-span-8">
          {!plan ? (
            <EmptyState
              icon={Sparkles}
              title="No plan generated for today yet"
              description="Enter your available hours on the left to rank assignments, exams, and low-attendance subjects into focused time blocks."
            />
          ) : (
            <>
              <Card>
                <CardContent className="space-y-4 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Badge variant={plan.usedFallback ? 'warning' : 'default'}>
                        {plan.usedFallback ? 'Deterministic Fallback' : 'Gemini AI Refined'}
                      </Badge>
                      <span className="text-xs text-muted-foreground font-mono">
                        {plan.dateKey}
                      </span>
                    </div>

                    <div className="text-xs font-medium text-muted-foreground tabular-nums">
                      {stats.doneStudy}/{stats.totalStudy} blocks done · {stats.loggedMinutes} min
                      logged
                    </div>
                  </div>

                  <p className="text-sm leading-relaxed text-foreground">{plan.summary}</p>

                  {plan.userNote && (
                    <p className="rounded-lg border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                      <span className="font-semibold text-foreground">Your note:</span>{' '}
                      {plan.userNote}
                    </p>
                  )}

                  {/* Re-plan bar */}
                  <div className="flex flex-col gap-2 rounded-xl border bg-muted/30 p-3 sm:flex-row sm:items-center">
                    <Input
                      placeholder="Optional note for rest of day (e.g., got delayed, keep 2h)..."
                      value={replanNote}
                      onChange={(e) => setReplanNote(e.target.value)}
                      className="h-9 bg-background text-xs"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant={stats.missedCount > 0 ? 'default' : 'outline'}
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
                  icon={AlertCircle}
                  title="No pending study tasks to schedule"
                  description="Add assignments or exams (or mark tasks incomplete) and regenerate your plan."
                />
              ) : (
                <div className="space-y-3">
                  {plan.blocks.map((block) => {
                    const subj = block.subjectId ? subjectMap.get(block.subjectId) : undefined;
                    const isBreak = block.type === 'break';
                    const isDone = block.status === 'done';
                    const isMissed = block.status === 'missed';

                    return (
                      <Card
                        key={block.blockId}
                        className={cn(
                          'transition-all',
                          isBreak && 'border-dashed bg-muted/30',
                          isDone && 'border-emerald-500/40 bg-emerald-500/5',
                          isMissed && 'border-destructive/40 bg-destructive/5 opacity-80',
                        )}
                      >
                        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                          <div className="min-w-0 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 font-mono text-xs font-semibold">
                                <Clock className="h-3 w-3 text-primary" />
                                {block.startTime}–{block.endTime}
                              </span>
                              <span className="text-xs text-muted-foreground tabular-nums">
                                {block.durationMinutes} min
                              </span>
                              {!isBreak && block.score > 0 && (
                                <Badge variant="secondary">Priority Score {block.score}</Badge>
                              )}
                              {subj && (
                                <Badge
                                  variant="outline"
                                  style={{ borderColor: subj.color, color: subj.color }}
                                >
                                  {subj.code}
                                </Badge>
                              )}
                              {isDone && <Badge variant="success">Done</Badge>}
                              {isMissed && <Badge variant="destructive">Missed</Badge>}
                            </div>

                            <div className="flex items-center gap-2">
                              {isBreak && <Coffee className="h-4 w-4 text-muted-foreground" />}
                              <h3
                                className={cn(
                                  'text-base font-semibold',
                                  isDone && 'line-through text-muted-foreground',
                                )}
                              >
                                {block.title}
                              </h3>
                            </div>

                            <p className="text-xs leading-relaxed text-muted-foreground">
                              {block.reason}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5">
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
                                className="border-emerald-500/35 hover:bg-emerald-500/10 hover:text-emerald-700 dark:hover:text-emerald-300"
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
                                className="border-destructive/35 hover:bg-destructive/10 hover:text-destructive"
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
                                title="Reset to pending"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
