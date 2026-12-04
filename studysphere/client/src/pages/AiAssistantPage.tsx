import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  BookOpenCheck,
  CheckCircle2,
  Eye,
  FileText,
  HelpCircle,
  Lightbulb,
  Loader2,
  RotateCcw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import type {
  AiExplainResult,
  AiQuizResult,
  AiSummarizeResult,
} from '@shared/types/domain';
import { explainTopicApi, generateQuizApi, summarizeTextApi } from '../api/ai.api';
import { ApiClientError } from '../api/client';
import { listSubjectsApi, subjectKeys } from '../api/subjects.api';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { EmptyState } from '../components/ui/empty-state';
import { ErrorState } from '../components/ui/error-state';
import { Input, Label, Select, Textarea } from '../components/ui/input';
import { MarkdownContent } from '../components/ui/markdown-content';
import { PageHeader } from '../components/ui/page-header';
import { ProgressRing } from '../components/ui/progress-ring';
import { SectionCard } from '../components/ui/section-card';
import { SkeletonCard } from '../components/ui/skeleton-card';
import { useToast } from '../components/ui/toast';
import { cn } from '../lib/utils';

type AssistantTab = 'explain' | 'summarize' | 'quiz';

const explainSchema = z.object({
  topic: z.string().trim().min(2, 'Enter a topic (at least 2 characters)').max(160),
  level: z.enum(['beginner', 'intermediate', 'exam_prep']),
});

const summarizeSchema = z.object({
  text: z
    .string()
    .trim()
    .min(40, 'Paste at least 40 characters of notes to summarise')
    .max(15000, 'Text must be under 15,000 characters'),
  format: z.enum(['bullets', 'cornell', 'quick_revision']),
});

const quizSchema = z.object({
  topic: z.string().trim().max(160),
  mcqCount: z.number().int().min(1, 'Min 1 MCQ').max(10, 'Max 10 MCQs'),
  shortAnswerCount: z
    .number()
    .int()
    .min(1, 'Min 1 short answer')
    .max(6, 'Max 6 short answers'),
});

type ExplainFormValues = z.infer<typeof explainSchema>;
type SummarizeFormValues = z.infer<typeof summarizeSchema>;
type QuizFormValues = z.infer<typeof quizSchema>;

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E'];

export function AiAssistantPage() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<AssistantTab>('explain');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');

  const subjectsQuery = useQuery({ queryKey: subjectKeys.all, queryFn: listSubjectsApi });
  const subjects = subjectsQuery.data ?? [];
  const effectiveQuizSubjectId = selectedSubjectId || subjects[0]?.id || '';

  // Results & Quiz Interactive State
  const [explainResult, setExplainResult] = useState<AiExplainResult | null>(null);
  const [explainLevelUsed, setExplainLevelUsed] = useState<
    'beginner' | 'intermediate' | 'exam_prep'
  >('intermediate');
  const [sumResult, setSumResult] = useState<AiSummarizeResult | null>(null);
  const [quizResult, setQuizResult] = useState<AiQuizResult | null>(null);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [revealedShortIds, setRevealedShortIds] = useState<Record<string, boolean>>({});

  // Forms
  const explainForm = useForm<ExplainFormValues>({
    resolver: zodResolver(explainSchema),
    defaultValues: { topic: '', level: 'intermediate' },
  });

  const summarizeForm = useForm<SummarizeFormValues>({
    resolver: zodResolver(summarizeSchema),
    defaultValues: { text: '', format: 'bullets' },
  });

  const quizForm = useForm<QuizFormValues>({
    resolver: zodResolver(quizSchema),
    defaultValues: { topic: '', mcqCount: 4, shortAnswerCount: 2 },
  });

  const sumTextWatch = summarizeForm.watch('text');

  // Mutations
  const explainMutation = useMutation({
    mutationFn: (values: ExplainFormValues) => {
      setExplainLevelUsed(values.level);
      return explainTopicApi({
        subjectId: selectedSubjectId || undefined,
        topic: values.topic,
        level: values.level,
      });
    },
    onSuccess: (data) => setExplainResult(data),
    onError: (err) =>
      toast({
        variant: 'error',
        title: 'Explain failed',
        description: err instanceof ApiClientError ? err.message : 'Please try again.',
      }),
  });

  const summarizeMutation = useMutation({
    mutationFn: (values: SummarizeFormValues) =>
      summarizeTextApi({
        subjectId: selectedSubjectId || undefined,
        text: values.text,
        format: values.format,
      }),
    onSuccess: (data) => setSumResult(data),
    onError: (err) =>
      toast({
        variant: 'error',
        title: 'Summarise failed',
        description: err instanceof ApiClientError ? err.message : 'Please try again.',
      }),
  });

  const quizMutation = useMutation({
    mutationFn: (values: QuizFormValues) =>
      generateQuizApi({
        subjectId: effectiveQuizSubjectId,
        topic: values.topic || undefined,
        mcqCount: values.mcqCount,
        shortAnswerCount: values.shortAnswerCount,
      }),
    onSuccess: (data) => {
      setQuizResult(data);
      setSelectedAnswers({});
      setRevealedShortIds({});
      toast({ variant: 'success', title: 'Practice quiz ready' });
    },
    onError: (err) =>
      toast({
        variant: 'error',
        title: 'Quiz generation failed',
        description: err instanceof ApiClientError ? err.message : 'Please try again.',
      }),
  });

  const retryQuiz = () => {
    setSelectedAnswers({});
    setRevealedShortIds({});
    toast({ variant: 'info', title: 'Quiz reset — try again!' });
  };

  const totalMcqs = quizResult?.mcqs.length ?? 0;
  const answeredCount = quizResult
    ? quizResult.mcqs.filter((q) => selectedAnswers[q.id] !== undefined).length
    : 0;
  const correctCount = quizResult
    ? quizResult.mcqs.filter((q) => selectedAnswers[q.id] === q.correctIndex).length
    : 0;
  const allMcqsAnswered = totalMcqs > 0 && answeredCount === totalMcqs;
  const scorePct = totalMcqs > 0 ? Math.round((correctCount / totalMcqs) * 100) : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Gemini Study Companion"
        title="AI Assistant"
        description="Pick a subject context and switch between Explain, Summarise, and Interactive Quiz modes."
        actions={
          <div className="w-full sm:w-64">
            <Select
              aria-label="Active subject context"
              value={selectedSubjectId}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
            >
              <option value="">
                {activeTab === 'quiz' && subjects[0]
                  ? `Auto: ${subjects[0].code} — ${subjects[0].name}`
                  : 'General / Any Subject'}
              </option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} — {s.name}
                </option>
              ))}
            </Select>
          </div>
        }
      />

      {subjectsQuery.isError && (
        <ErrorState
          title="Could not load subjects"
          description="Subject context options are temporarily unavailable."
          onRetry={() => void subjectsQuery.refetch()}
        />
      )}

      {/* Mode Tabs */}
      <div
        role="tablist"
        aria-label="AI Assistant modes"
        className="inline-flex w-full flex-wrap gap-1 rounded-card border bg-card p-1 shadow-orbit-sm sm:w-auto"
      >
        {[
          { id: 'explain' as const, label: 'Explain', icon: Lightbulb },
          { id: 'summarize' as const, label: 'Summarise', icon: FileText },
          { id: 'quiz' as const, label: 'Quiz', icon: HelpCircle },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'inline-flex flex-1 items-center justify-center gap-2 rounded-control px-4 py-2 text-sm font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 sm:flex-initial',
                active
                  ? 'bg-primary text-primary-foreground shadow-orbit-sm'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Explain Mode */}
      {activeTab === 'explain' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <SectionCard
            title="Concept Explainer"
            description="Get a structured explanation, key takeaways, worked example, and common exam trap."
            className="lg:col-span-5 lg:self-start"
          >
            <form
              onSubmit={explainForm.handleSubmit((v) => explainMutation.mutate(v))}
              className="space-y-4"
            >
              <div>
                <Label htmlFor="exp-topic">Topic or Concept</Label>
                <Input
                  id="exp-topic"
                  placeholder="e.g., Banker's Algorithm for Deadlock Avoidance"
                  className={cn(
                    explainForm.formState.errors.topic &&
                      'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
                  )}
                  {...explainForm.register('topic')}
                />
                {explainForm.formState.errors.topic && (
                  <p className="mt-1 text-xs text-red-700 dark:text-destructive">
                    {explainForm.formState.errors.topic.message}
                  </p>
                )}
              </div>

              <div>
                <Label htmlFor="exp-level">Depth</Label>
                <Select id="exp-level" {...explainForm.register('level')}>
                  <option value="beginner">Beginner (intuitive basics)</option>
                  <option value="intermediate">Intermediate (college standard)</option>
                  <option value="exam_prep">Exam Prep (concise &amp; high-yield)</option>
                </Select>
              </div>

              <Button
                type="submit"
                variant="gradient"
                className="w-full"
                disabled={explainMutation.isPending}
              >
                {explainMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Explaining Concept...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Explain Topic
                  </>
                )}
              </Button>
            </form>
          </SectionCard>

          <div className="lg:col-span-7">
            {explainMutation.isPending ? (
              <SkeletonCard lines={5} />
            ) : explainMutation.isError ? (
              <ErrorState
                title="Could not generate explanation"
                description="Check your connection or AI configuration and try again."
                onRetry={() =>
                  explainForm.handleSubmit((v) => explainMutation.mutate(v))()
                }
              />
            ) : !explainResult ? (
              <EmptyState
                icon={Lightbulb}
                title="Ask about any syllabus topic"
                description="Choose a subject above and enter a concept to get formatted markdown notes and worked examples."
              />
            ) : (
              <Card>
                <CardHeader>
                  <div className="flex flex-wrap items-center gap-2">
                    {explainResult.subjectName && (
                      <Badge variant="secondary">{explainResult.subjectName}</Badge>
                    )}
                    <Badge>{explainLevelUsed.replace('_', ' ')}</Badge>
                  </div>
                  <CardTitle className="mt-2">{explainResult.topic}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-5">
                  <MarkdownContent content={explainResult.explanation} />

                  <div>
                    <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Key Takeaways
                    </h4>
                    <ul className="list-disc space-y-1.5 pl-5 text-sm">
                      {explainResult.keyPoints.map((pt, idx) => (
                        <li key={idx}>
                          <MarkdownContent content={pt} inline />
                        </li>
                      ))}
                    </ul>
                  </div>

                  {explainResult.example && (
                    <div className="rounded-control border bg-background/70 p-4">
                      <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
                        Worked Example
                      </p>
                      <MarkdownContent content={explainResult.example} />
                    </div>
                  )}

                  {explainResult.commonMistake && (
                    <div className="rounded-control border border-warning/35 bg-warning/10 p-4 text-sm">
                      <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-800 dark:text-warning">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Common Exam Mistake
                      </p>
                      <MarkdownContent content={explainResult.commonMistake} />
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}

      {/* Summarise Mode */}
      {activeTab === 'summarize' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <SectionCard
            title="Notes Summariser"
            description="Paste lecture slides, textbook paragraphs, or handouts for crisp revision."
            className="lg:col-span-5 lg:self-start"
          >
            <form
              onSubmit={summarizeForm.handleSubmit((v) => summarizeMutation.mutate(v))}
              className="space-y-4"
            >
              <div>
                <Label htmlFor="sum-format">Summary Format</Label>
                <Select id="sum-format" {...summarizeForm.register('format')}>
                  <option value="bullets">Bullet Points</option>
                  <option value="quick_revision">Quick Revision Sheet</option>
                  <option value="cornell">Cornell Notes</option>
                </Select>
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <Label htmlFor="sum-text" className="mb-0">
                    Pasted Study Text
                  </Label>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {sumTextWatch.length}/15000
                  </span>
                </div>
                <Textarea
                  id="sum-text"
                  rows={8}
                  placeholder="Paste lecture notes or reading material here (min 40 characters)..."
                  className={cn(
                    summarizeForm.formState.errors.text &&
                      'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
                  )}
                  {...summarizeForm.register('text')}
                />
                {summarizeForm.formState.errors.text && (
                  <p className="mt-1 text-xs text-red-700 dark:text-destructive">
                    {summarizeForm.formState.errors.text.message}
                  </p>
                )}
              </div>

              <Button
                type="submit"
                variant="gradient"
                className="w-full"
                disabled={summarizeMutation.isPending}
              >
                {summarizeMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Summarising Notes...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Summarise Notes
                  </>
                )}
              </Button>
            </form>
          </SectionCard>

          <div className="lg:col-span-7">
            {summarizeMutation.isPending ? (
              <SkeletonCard lines={5} />
            ) : summarizeMutation.isError ? (
              <ErrorState
                title="Could not summarise notes"
                description="Unable to process your notes right now. Try again."
                onRetry={() =>
                  summarizeForm.handleSubmit((v) => summarizeMutation.mutate(v))()
                }
              />
            ) : !sumResult ? (
              <EmptyState
                icon={FileText}
                title="Paste notes to distill key takeaways"
                description="Get a formatted synthesis, key takeaways, and definitions for fast exam revision."
              />
            ) : (
              <Card>
                <CardHeader>
                  <CardTitle>Summary &amp; Key Terms</CardTitle>
                </CardHeader>
                <CardContent className="space-y-5">
                  <MarkdownContent content={sumResult.summary} />

                  <div>
                    <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Key Takeaways
                    </h4>
                    <ul className="list-disc space-y-1.5 pl-5 text-sm">
                      {sumResult.keyTakeaways.map((item, idx) => (
                        <li key={idx}>
                          <MarkdownContent content={item} inline />
                        </li>
                      ))}
                    </ul>
                  </div>

                  {sumResult.termsToRemember.length > 0 && (
                    <div>
                      <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Terms to Remember
                      </h4>
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {sumResult.termsToRemember.map((t, idx) => (
                          <div
                            key={idx}
                            className="rounded-control border bg-background/70 p-3 text-xs"
                          >
                            <p className="font-semibold text-foreground">{t.term}</p>
                            <p className="mt-1 leading-relaxed text-muted-foreground">
                              {t.definition}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}

      {/* Interactive Quiz Mode */}
      {activeTab === 'quiz' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <SectionCard
            title="Practice Quiz Generator"
            description="Generate interactive MCQs and short-answer prompts for the selected subject."
            className="lg:col-span-4 lg:self-start"
          >
            {subjects.length === 0 ? (
              <EmptyState
                icon={BookOpenCheck}
                title="Add a subject first"
                description="Quizzes target one of your semester subjects."
                action={
                  <Link to="/attendance">
                    <Button size="sm">Add Subject</Button>
                  </Link>
                }
              />
            ) : (
              <form
                onSubmit={quizForm.handleSubmit((v) => quizMutation.mutate(v))}
                className="space-y-4"
              >
                <div>
                  <Label htmlFor="quiz-topic">Focus Topic (optional)</Label>
                  <Input
                    id="quiz-topic"
                    placeholder="e.g., B+ Trees & Indexing"
                    {...quizForm.register('topic')}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor="quiz-mcq">MCQs (1–10)</Label>
                    <Input
                      id="quiz-mcq"
                      type="number"
                      min={1}
                      max={10}
                      className={cn(
                        quizForm.formState.errors.mcqCount &&
                          'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
                      )}
                      {...quizForm.register('mcqCount', { valueAsNumber: true })}
                    />
                    {quizForm.formState.errors.mcqCount && (
                      <p className="mt-1 text-xs text-red-700 dark:text-destructive">
                        {quizForm.formState.errors.mcqCount.message}
                      </p>
                    )}
                  </div>
                  <div>
                    <Label htmlFor="quiz-sa">Short Answer (1–6)</Label>
                    <Input
                      id="quiz-sa"
                      type="number"
                      min={1}
                      max={6}
                      className={cn(
                        quizForm.formState.errors.shortAnswerCount &&
                          'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
                      )}
                      {...quizForm.register('shortAnswerCount', { valueAsNumber: true })}
                    />
                    {quizForm.formState.errors.shortAnswerCount && (
                      <p className="mt-1 text-xs text-red-700 dark:text-destructive">
                        {quizForm.formState.errors.shortAnswerCount.message}
                      </p>
                    )}
                  </div>
                </div>

                <Button
                  type="submit"
                  variant="gradient"
                  className="w-full"
                  disabled={quizMutation.isPending || !effectiveQuizSubjectId}
                >
                  {quizMutation.isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Generating Quiz...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Generate Practice Set
                    </>
                  )}
                </Button>
              </form>
            )}
          </SectionCard>

          <div className="space-y-4 lg:col-span-8">
            {quizMutation.isPending ? (
              <div className="space-y-4">
                <SkeletonCard lines={3} />
                <SkeletonCard lines={3} />
              </div>
            ) : quizMutation.isError ? (
              <ErrorState
                title="Could not generate quiz"
                description="Unable to create practice questions right now."
                onRetry={() => quizForm.handleSubmit((v) => quizMutation.mutate(v))()}
              />
            ) : !quizResult ? (
              <EmptyState
                icon={BookOpenCheck}
                title="Test yourself before exams"
                description="Select a subject above and generate an interactive quiz with instant answer feedback and explanations."
              />
            ) : (
              <>
                {/* Live Progress & Score Summary Header */}
                <Card className="shadow-orbit-md">
                  <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
                    <div className="flex items-center gap-4">
                      <ProgressRing
                        value={allMcqsAnswered ? scorePct : Math.round((answeredCount / Math.max(1, totalMcqs)) * 100)}
                        size={68}
                        strokeWidth={6}
                        tone={
                          !allMcqsAnswered
                            ? 'brand'
                            : scorePct >= 75
                              ? 'success'
                              : scorePct >= 50
                                ? 'warning'
                                : 'danger'
                        }
                        label={allMcqsAnswered ? `${scorePct}%` : `${answeredCount}/${totalMcqs}`}
                      />
                      <div>
                        <p className="font-display text-base font-semibold">
                          {quizResult.subjectName}
                        </p>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          {quizResult.topic || 'Core syllabus concepts'} · {answeredCount}/{totalMcqs}{' '}
                          MCQs answered · {correctCount} correct
                        </p>
                        {allMcqsAnswered && (
                          <p className="mt-1 text-xs font-medium text-primary">
                            {scorePct >= 80
                              ? 'Strong mastery — ready for exam speed!'
                              : scorePct >= 50
                                ? 'Solid progress — review the missed explanations below.'
                                : 'Keep practicing — check the explanations and hit Retry.'}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {answeredCount > 0 && (
                        <Button size="sm" variant="outline" onClick={retryQuiz}>
                          <RotateCcw className="h-3.5 w-3.5" />
                          Retry Quiz
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>

                {/* MCQs with Instant Feedback */}
                {quizResult.mcqs.map((q, idx) => {
                  const chosen = selectedAnswers[q.id];
                  const isAnswered = chosen !== undefined;
                  const isUserCorrect = chosen === q.correctIndex;

                  return (
                    <Card
                      key={q.id}
                      className={cn(
                        'transition-colors',
                        isAnswered &&
                          (isUserCorrect
                            ? 'border-success/40'
                            : 'border-destructive/40'),
                      )}
                    >
                      <CardContent className="space-y-3 p-5">
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-sm font-semibold leading-snug">
                            Q{idx + 1}. {q.question}
                          </p>
                          {isAnswered && (
                            <Badge variant={isUserCorrect ? 'success' : 'destructive'}>
                              {isUserCorrect ? 'Correct' : 'Incorrect'}
                            </Badge>
                          )}
                        </div>

                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {q.options.map((opt, optIdx) => {
                            const isSelected = chosen === optIdx;
                            const isCorrectOpt = optIdx === q.correctIndex;

                            return (
                              <button
                                key={optIdx}
                                type="button"
                                disabled={isAnswered}
                                onClick={() =>
                                  setSelectedAnswers((prev) => ({
                                    ...prev,
                                    [q.id]: optIdx,
                                  }))
                                }
                                className={cn(
                                  'flex items-center justify-between gap-2 rounded-control border px-3.5 py-2.5 text-left text-xs font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                                  !isAnswered &&
                                    'bg-background/70 hover:border-primary/40 hover:bg-muted',
                                  isAnswered &&
                                    isCorrectOpt &&
                                    'border-success bg-success/10 text-emerald-700 dark:text-success',
                                  isAnswered &&
                                    isSelected &&
                                    !isCorrectOpt &&
                                    'border-destructive bg-destructive/10 text-red-700 dark:text-destructive',
                                  isAnswered &&
                                    !isSelected &&
                                    !isCorrectOpt &&
                                    'opacity-60',
                                )}
                              >
                                <span className="flex min-w-0 items-start gap-2">
                                  <span className="font-mono font-bold">
                                    {OPTION_LETTERS[optIdx] ?? optIdx + 1}.
                                  </span>
                                  <span>{opt}</span>
                                </span>
                                {isAnswered && isCorrectOpt && (
                                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                                )}
                                {isAnswered && isSelected && !isCorrectOpt && (
                                  <XCircle className="h-4 w-4 shrink-0" />
                                )}
                              </button>
                            );
                          })}
                        </div>

                        {isAnswered && (
                          <div className="rounded-control border bg-muted/40 px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground">
                            <span className="font-semibold text-foreground">Explanation: </span>
                            <MarkdownContent content={q.explanation} inline className="text-xs" />
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}

                {/* Short Answer Prompts */}
                {quizResult.shortAnswers.map((q, idx) => {
                  const revealed = Boolean(revealedShortIds[q.id]);
                  return (
                    <Card key={q.id}>
                      <CardContent className="space-y-3 p-5">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <p className="flex-1 text-sm font-semibold leading-snug">
                            Short Answer {idx + 1}: {q.question}
                          </p>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              setRevealedShortIds((prev) => ({
                                ...prev,
                                [q.id]: !prev[q.id],
                              }))
                            }
                          >
                            <Eye className="h-3.5 w-3.5" />
                            {revealed ? 'Hide Answer' : 'Reveal Answer'}
                          </Button>
                        </div>

                        {revealed && (
                          <div className="space-y-2.5 rounded-control border bg-background/70 p-4 text-xs">
                            <MarkdownContent content={q.sampleAnswer} />
                            {q.keyPoints.length > 0 && (
                              <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
                                {q.keyPoints.map((kp, kIdx) => (
                                  <li key={kIdx}>{kp}</li>
                                ))}
                              </ul>
                            )}
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
