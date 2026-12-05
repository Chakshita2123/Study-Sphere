import { useEffect, useMemo, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  Check,
  CheckCircle2,
  Clock,
  Copy,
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
import { Link, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import type {
  AiExplainResult,
  AiMcqItem,
  AiQuizResult,
  AiShortAnswerItem,
  AiSummarizeResult,
} from '@shared/types/domain';
import { explainTopicApi, generateQuizApi, summarizeTextApi } from '../api/ai.api';
import { ApiClientError } from '../api/client';
import { listSubjectsApi, subjectKeys } from '../api/subjects.api';
import { StudyMaterialDropzone } from '../components/ai/StudyMaterialDropzone';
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

type QuizStepItem =
  | { kind: 'mcq'; item: AiMcqItem; index: number }
  | { kind: 'short'; item: AiShortAnswerItem; index: number };

const explainSchema = z.object({
  topic: z.string().trim().max(200),
  instruction: z.string().trim().max(300),
  level: z.enum(['simple', 'detailed']),
});

const summarizeSchema = z.object({
  text: z.string().trim().max(15000, 'Text must be under 15,000 characters'),
  instruction: z.string().trim().max(300),
  style: z.enum(['short', 'bullets', 'exam-notes']),
});

const quizSchema = z.object({
  topic: z.string().trim().max(200),
  instruction: z.string().trim().max(300),
  count: z.number().int().min(3, 'Minimum 3 questions').max(10, 'Maximum 10 questions'),
  difficulty: z.enum(['easy', 'medium', 'hard']),
});

type ExplainFormValues = z.infer<typeof explainSchema>;
type SummarizeFormValues = z.infer<typeof summarizeSchema>;
type QuizFormValues = z.infer<typeof quizSchema>;

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

function getFriendlyAiError(error: unknown, fallback: string): { title: string; description: string } {
  if (error instanceof ApiClientError) {
    if (error.status === 429 || error.code === 'RATE_LIMIT_EXCEEDED' || error.code === 'AI_RATE_LIMITED') {
      return {
        title: 'AI rate limit reached',
        description: error.message || 'You have hit the AI request limit. Wait a few minutes and try again.',
      };
    }
    if (error.status === 503 || error.code === 'AI_NOT_CONFIGURED') {
      return {
        title: 'AI assistant unavailable',
        description: error.message || 'The AI service is currently unavailable. Please try again later.',
      };
    }
    if (error.code === 'MATERIAL_NO_TEXT') {
      return {
        title: 'No readable text found',
        description: error.message,
      };
    }
    if (error.code === 'MATERIAL_ENCRYPTED') {
      return {
        title: 'File is password-protected',
        description: error.message,
      };
    }
    if (error.code === 'MATERIAL_TOO_LARGE' || error.code === 'UPLOAD_ERROR') {
      return {
        title: 'Upload limit exceeded',
        description: error.message,
      };
    }
    if (error.code === 'MATERIAL_UNSUPPORTED' || error.code === 'MATERIAL_EMPTY') {
      return {
        title: 'Invalid study material',
        description: error.message,
      };
    }
    return {
      title: 'Request could not be completed',
      description: error.message || fallback,
    };
  }
  return { title: 'Request failed', description: fallback };
}

function formatExplainMarkdown(result: AiExplainResult): string {
  const parts = [
    `# ${result.topic}`,
    result.subjectName ? `Subject: ${result.subjectName}` : '',
    '',
    result.explanation,
    '',
    '## Key Points',
    ...result.keyPoints.map((pt) => `- ${pt}`),
    result.example ? `\n## Worked Example\n${result.example}` : '',
    result.commonMistake ? `\n## Common Exam Mistake\n${result.commonMistake}` : '',
  ];
  return parts.filter(Boolean).join('\n');
}

function formatSummarizeMarkdown(result: AiSummarizeResult): string {
  const parts = [
    '# Summary',
    result.summary,
    '',
    '## Key Takeaways',
    ...result.keyTakeaways.map((t) => `- ${t}`),
    ...(result.termsToRemember.length > 0
      ? [
          '',
          '## Terms to Remember',
          ...result.termsToRemember.map((t) => `- **${t.term}**: ${t.definition}`),
        ]
      : []),
  ];
  return parts.join('\n');
}

function formatQuizMarkdown(result: AiQuizResult): string {
  const parts = [
    `# Practice Quiz${result.subjectName ? ` — ${result.subjectName}` : ''}`,
    result.topic ? `Topic: ${result.topic}` : '',
    '',
    ...result.mcqs.map(
      (q, i) =>
        `Q${i + 1}. ${q.question}\n${q.options
          .map((opt, idx) => `  ${OPTION_LETTERS[idx] ?? idx + 1}. ${opt}`)
          .join('\n')}\nAnswer: ${OPTION_LETTERS[q.correctIndex] ?? q.correctIndex + 1} — ${q.explanation}`,
    ),
    '',
    ...result.shortAnswers.map(
      (sa, i) =>
        `Short Answer ${i + 1}. ${sa.question}\nModel Answer: ${sa.modelAnswer || sa.sampleAnswer || ''}`,
    ),
  ];
  return parts.filter(Boolean).join('\n\n');
}

export function AiAssistantPage() {
  const { toast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [activeTab, setActiveTab] = useState<AssistantTab>('explain');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const subjectsQuery = useQuery({ queryKey: subjectKeys.all, queryFn: listSubjectsApi });
  const subjects = subjectsQuery.data ?? [];

  const [explainResult, setExplainResult] = useState<AiExplainResult | null>(null);
  const [explainLevelUsed, setExplainLevelUsed] = useState<'simple' | 'detailed'>('simple');
  const [sumResult, setSumResult] = useState<AiSummarizeResult | null>(null);
  const [quizResult, setQuizResult] = useState<AiQuizResult | null>(null);
  const [quizSubjectUsed, setQuizSubjectUsed] = useState<string>('');
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [revealedShortIds, setRevealedShortIds] = useState<Record<string, boolean>>({});
  const [quizStepIndex, setQuizStepIndex] = useState(0);
  const [quizSummaryOpen, setQuizSummaryOpen] = useState(false);

  const explainForm = useForm<ExplainFormValues>({
    resolver: zodResolver(explainSchema),
    defaultValues: { topic: '', instruction: '', level: 'simple' },
  });

  const summarizeForm = useForm<SummarizeFormValues>({
    resolver: zodResolver(summarizeSchema),
    defaultValues: { text: '', instruction: '', style: 'bullets' },
  });

  const quizForm = useForm<QuizFormValues>({
    resolver: zodResolver(quizSchema),
    defaultValues: { topic: '', instruction: '', count: 5, difficulty: 'medium' },
  });

  // Support deep links such as /assistant?tab=quiz&subjectId=...&topic=...
  useEffect(() => {
    const tabParam = searchParams.get('tab');
    const subjectParam = searchParams.get('subjectId');
    const topicParam = searchParams.get('topic');
    if (!tabParam && !subjectParam && !topicParam) return;

    if (tabParam === 'explain' || tabParam === 'summarize' || tabParam === 'quiz') {
      setActiveTab(tabParam);
    }
    if (subjectParam) {
      setSelectedSubjectId(subjectParam);
    }
    if (topicParam) {
      if (tabParam === 'explain') {
        explainForm.setValue('topic', topicParam);
      } else {
        quizForm.setValue('topic', topicParam);
      }
    }

    const next = new URLSearchParams(searchParams);
    next.delete('tab');
    next.delete('subjectId');
    next.delete('topic');
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams, explainForm, quizForm]);

  const sumTextWatch = summarizeForm.watch('text');

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      toast({ variant: 'success', title: 'Copied to clipboard' });
      window.setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      toast({
        variant: 'error',
        title: 'Clipboard unavailable',
        description: 'Copy the text manually from the card.',
      });
    }
  };

  const explainMutation = useMutation({
    mutationFn: (values: ExplainFormValues) => {
      if (!attachedFile && values.topic.trim().length < 2) {
        throw new ApiClientError(
          400,
          'Enter a topic (at least 2 characters) or upload study material.',
          'VALIDATION_ERROR',
        );
      }
      setExplainLevelUsed(values.level);
      return explainTopicApi({
        subjectId: selectedSubjectId || undefined,
        topic: values.topic.trim() || undefined,
        instruction: values.instruction.trim() || undefined,
        level: values.level,
        file: attachedFile ?? undefined,
      });
    },
    onSuccess: (data) => setExplainResult(data),
    onError: (err) => {
      const info = getFriendlyAiError(err, 'Please try again.');
      toast({ variant: 'error', title: info.title, description: info.description });
    },
  });

  const summarizeMutation = useMutation({
    mutationFn: (values: SummarizeFormValues) => {
      if (!attachedFile && values.text.trim().length < 40) {
        throw new ApiClientError(
          400,
          'Paste at least 40 characters of notes or upload study material.',
          'VALIDATION_ERROR',
        );
      }
      return summarizeTextApi({
        subjectId: selectedSubjectId || undefined,
        text: values.text.trim() || undefined,
        instruction: values.instruction.trim() || undefined,
        style: values.style,
        file: attachedFile ?? undefined,
      });
    },
    onSuccess: (data) => setSumResult(data),
    onError: (err) => {
      const info = getFriendlyAiError(err, 'Please try again.');
      toast({ variant: 'error', title: info.title, description: info.description });
    },
  });

  const quizMutation = useMutation({
    mutationFn: (values: QuizFormValues) => {
      if (!attachedFile && !selectedSubjectId && values.topic.trim().length < 2) {
        throw new ApiClientError(
          400,
          'Select a subject, enter a topic (at least 2 characters), or upload study material.',
          'VALIDATION_ERROR',
        );
      }
      setQuizSubjectUsed(selectedSubjectId);
      return generateQuizApi({
        subjectId: selectedSubjectId || undefined,
        topic: values.topic.trim() || undefined,
        instruction: values.instruction.trim() || undefined,
        count: values.count,
        difficulty: values.difficulty,
        file: attachedFile ?? undefined,
      });
    },
    onSuccess: (data) => {
      setQuizResult(data);
      setSelectedAnswers({});
      setRevealedShortIds({});
      setQuizStepIndex(0);
      setQuizSummaryOpen(false);
      toast({ variant: 'success', title: 'Practice quiz ready' });
    },
    onError: (err) => {
      const info = getFriendlyAiError(err, 'Please try again.');
      toast({ variant: 'error', title: info.title, description: info.description });
    },
  });

  const quizSteps = useMemo<QuizStepItem[]>(() => {
    if (!quizResult) return [];
    const items: QuizStepItem[] = [];
    quizResult.mcqs.forEach((item, index) => items.push({ kind: 'mcq', item, index }));
    quizResult.shortAnswers.forEach((item, index) => items.push({ kind: 'short', item, index }));
    return items;
  }, [quizResult]);

  const retryQuiz = () => {
    setSelectedAnswers({});
    setRevealedShortIds({});
    setQuizStepIndex(0);
    setQuizSummaryOpen(false);
    toast({ variant: 'info', title: 'Quiz reset — try again!' });
  };

  const startNewQuiz = () => {
    setQuizResult(null);
    setSelectedAnswers({});
    setRevealedShortIds({});
    setQuizStepIndex(0);
    setQuizSummaryOpen(false);
  };

  const totalMcqs = quizResult?.mcqs.length ?? 0;
  const answeredCount = quizResult
    ? quizResult.mcqs.filter((q) => selectedAnswers[q.id] !== undefined).length
    : 0;
  const correctCount = quizResult
    ? quizResult.mcqs.filter((q) => selectedAnswers[q.id] === q.correctIndex).length
    : 0;
  const scorePct = totalMcqs > 0 ? Math.round((correctCount / totalMcqs) * 100) : 0;

  const activeQuizStep = quizSteps[quizStepIndex];
  const logSessionSubject = quizSubjectUsed || subjects[0]?.id || '';
  const logSessionNote = quizResult
    ? `Quiz practice: ${quizResult.topic || quizResult.subjectName || 'Study Review'} (${correctCount}/${totalMcqs} MCQs)`
    : 'AI Quiz practice';

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Gemini Study Companion"
        title="AI Assistant"
        description="Upload slides, PDFs, or photos—or enter a topic—to Explain, Summarise, or Quiz yourself."
        actions={
          <div className="w-full sm:w-64">
            <Select
              aria-label="Active subject context"
              value={selectedSubjectId}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
            >
              <option value="">General / Any Subject</option>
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
        onKeyDown={(e) => {
          const order: AssistantTab[] = ['explain', 'summarize', 'quiz'];
          const currentIdx = order.indexOf(activeTab);
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            setActiveTab(order[(currentIdx + 1) % order.length]!);
          } else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            setActiveTab(order[(currentIdx - 1 + order.length) % order.length]!);
          }
        }}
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
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <SectionCard
            title="Concept Explainer"
            description="Upload study material or enter a topic for an explanation, worked example, and key points."
            className="lg:col-span-5 lg:self-start"
          >
            <form
              onSubmit={explainForm.handleSubmit((v) => explainMutation.mutate(v))}
              className="space-y-4"
            >
              <StudyMaterialDropzone
                file={attachedFile}
                onFileChange={setAttachedFile}
                disabled={explainMutation.isPending}
              />

              <div>
                <Label htmlFor="exp-topic">
                  Topic or Concept{' '}
                  {attachedFile && <span className="font-normal text-muted-foreground">(optional)</span>}
                </Label>
                <Input
                  id="exp-topic"
                  placeholder={
                    attachedFile
                      ? 'Optional topic (e.g., Deadlock Avoidance)'
                      : "e.g., Banker's Algorithm for Deadlock Avoidance"
                  }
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
                <Label htmlFor="exp-instruction">
                  What do you want from this material?{' '}
                  <span className="font-normal text-muted-foreground">(optional)</span>
                </Label>
                <Input
                  id="exp-instruction"
                  placeholder='e.g., "Explain slide 4" or "I don&apos;t understand the proof"'
                  {...explainForm.register('instruction')}
                />
              </div>

              <div>
                <Label htmlFor="exp-level">Explanation Level</Label>
                <Select id="exp-level" {...explainForm.register('level')}>
                  <option value="simple">Simple (clear &amp; intuitive)</option>
                  <option value="detailed">Detailed (in-depth &amp; exam-ready)</option>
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
                    {attachedFile ? 'Reading your material...' : 'Explaining Concept...'}
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Explain
                  </>
                )}
              </Button>
            </form>
          </SectionCard>

          <div className="lg:col-span-7">
            {explainMutation.isPending ? (
              <div className="space-y-3">
                {attachedFile && (
                  <div className="flex items-center gap-2 rounded-control border border-primary/25 bg-primary/[0.04] px-4 py-2.5 text-xs font-medium text-foreground">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                    <span>Reading your material ({attachedFile.name})...</span>
                  </div>
                )}
                <SkeletonCard lines={5} />
              </div>
            ) : explainMutation.isError ? (
              (() => {
                const errInfo = getFriendlyAiError(
                  explainMutation.error,
                  'Check your connection or try again.',
                );
                return (
                  <ErrorState
                    title={errInfo.title}
                    description={errInfo.description}
                    onRetry={() =>
                      explainForm.handleSubmit((v) => explainMutation.mutate(v))()
                    }
                  />
                );
              })()
            ) : !explainResult ? (
              <EmptyState
                icon={Lightbulb}
                title="Ask about any syllabus topic or file"
                description="Upload a PDF, image, PPTX, DOCX, or TXT—or type a concept—to get formatted markdown notes and worked examples."
              />
            ) : (
              <Card>
                <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      {explainResult.subjectName && (
                        <Badge variant="secondary">{explainResult.subjectName}</Badge>
                      )}
                      <Badge className="capitalize">{explainLevelUsed}</Badge>
                    </div>
                    <CardTitle className="mt-2">{explainResult.topic}</CardTitle>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void copyText('explain', formatExplainMarkdown(explainResult))}
                    aria-label="Copy explanation"
                  >
                    {copiedId === 'explain' ? (
                      <Check className="h-3.5 w-3.5 text-success" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedId === 'explain' ? 'Copied' : 'Copy'}
                  </Button>
                </CardHeader>
                <CardContent className="space-y-5">
                  <MarkdownContent content={explainResult.explanation} />

                  <div>
                    <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Key Points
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
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <SectionCard
            title="Notes Summariser"
            description="Upload lecture slides/PDFs or paste excerpts for crisp revision notes."
            className="lg:col-span-5 lg:self-start"
          >
            <form
              onSubmit={summarizeForm.handleSubmit((v) => summarizeMutation.mutate(v))}
              className="space-y-4"
            >
              <StudyMaterialDropzone
                file={attachedFile}
                onFileChange={setAttachedFile}
                disabled={summarizeMutation.isPending}
              />

              <div>
                <Label htmlFor="sum-style">Summary Style</Label>
                <Select id="sum-style" {...summarizeForm.register('style')}>
                  <option value="short">Short (ultra-concise synthesis)</option>
                  <option value="bullets">Bullets (scannable key points)</option>
                  <option value="exam-notes">Exam Notes (definitions &amp; high-yield)</option>
                </Select>
              </div>

              <div>
                <Label htmlFor="sum-instruction">
                  What do you want from this material?{' '}
                  <span className="font-normal text-muted-foreground">(optional)</span>
                </Label>
                <Input
                  id="sum-instruction"
                  placeholder='e.g., "Focus on formulas from slides 5–10"'
                  {...summarizeForm.register('instruction')}
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <Label htmlFor="sum-text" className="mb-0">
                    Pasted Study Text{' '}
                    {attachedFile && <span className="font-normal text-muted-foreground">(optional)</span>}
                  </Label>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {sumTextWatch.length}/15000
                  </span>
                </div>
                <Textarea
                  id="sum-text"
                  rows={6}
                  placeholder={
                    attachedFile
                      ? 'Optional extra text (or leave blank to summarise your uploaded file)...'
                      : 'Paste lecture notes or reading material here (min 40 characters)...'
                  }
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
                    {attachedFile ? 'Reading your material...' : 'Summarising Notes...'}
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Summarise
                  </>
                )}
              </Button>
            </form>
          </SectionCard>

          <div className="lg:col-span-7">
            {summarizeMutation.isPending ? (
              <div className="space-y-3">
                {attachedFile && (
                  <div className="flex items-center gap-2 rounded-control border border-primary/25 bg-primary/[0.04] px-4 py-2.5 text-xs font-medium text-foreground">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                    <span>Reading your material ({attachedFile.name})...</span>
                  </div>
                )}
                <SkeletonCard lines={5} />
              </div>
            ) : summarizeMutation.isError ? (
              (() => {
                const errInfo = getFriendlyAiError(
                  summarizeMutation.error,
                  'Unable to process your material right now. Try again.',
                );
                return (
                  <ErrorState
                    title={errInfo.title}
                    description={errInfo.description}
                    onRetry={() =>
                      summarizeForm.handleSubmit((v) => summarizeMutation.mutate(v))()
                    }
                  />
                );
              })()
            ) : !sumResult ? (
              <EmptyState
                icon={FileText}
                title="Upload material or paste notes"
                description="Get a formatted synthesis, key takeaways, and definitions for fast exam revision."
              />
            ) : (
              <Card>
                <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      {sumResult.style && (
                        <Badge variant="secondary" className="capitalize">
                          {sumResult.style.replace('-', ' ')}
                        </Badge>
                      )}
                    </div>
                    <CardTitle className="mt-1.5">Summary &amp; Key Terms</CardTitle>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void copyText('summarize', formatSummarizeMarkdown(sumResult))}
                    aria-label="Copy summary"
                  >
                    {copiedId === 'summarize' ? (
                      <Check className="h-3.5 w-3.5 text-success" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedId === 'summarize' ? 'Copied' : 'Copy'}
                  </Button>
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
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <SectionCard
            title="Practice Quiz Generator"
            description="Generate an interactive step-by-step quiz from uploaded material, subject, or topic."
            className="lg:col-span-4 lg:self-start"
          >
            <form
              onSubmit={quizForm.handleSubmit((v) => quizMutation.mutate(v))}
              className="space-y-4"
            >
              <StudyMaterialDropzone
                file={attachedFile}
                onFileChange={setAttachedFile}
                disabled={quizMutation.isPending}
              />

              <div>
                <Label htmlFor="quiz-topic">
                  Topic{' '}
                  {attachedFile || selectedSubjectId
                    ? '(optional)'
                    : '(required if no subject or file)'}
                </Label>
                <Input
                  id="quiz-topic"
                  placeholder="e.g., B+ Trees & Indexing"
                  {...quizForm.register('topic')}
                />
                {quizForm.formState.errors.topic && (
                  <p className="mt-1 text-xs text-red-700 dark:text-destructive">
                    {quizForm.formState.errors.topic.message}
                  </p>
                )}
              </div>

              <div>
                <Label htmlFor="quiz-instruction">
                  What do you want from this material?{' '}
                  <span className="font-normal text-muted-foreground">(optional)</span>
                </Label>
                <Input
                  id="quiz-instruction"
                  placeholder='e.g., "Quiz me on page 3 numericals"'
                  {...quizForm.register('instruction')}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="quiz-count">MCQs (3–10)</Label>
                  <Input
                    id="quiz-count"
                    type="number"
                    min={3}
                    max={10}
                    className={cn(
                      quizForm.formState.errors.count &&
                        'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
                    )}
                    {...quizForm.register('count', { valueAsNumber: true })}
                  />
                  {quizForm.formState.errors.count && (
                    <p className="mt-1 text-xs text-red-700 dark:text-destructive">
                      {quizForm.formState.errors.count.message}
                    </p>
                  )}
                </div>

                <div>
                  <Label htmlFor="quiz-difficulty">Difficulty</Label>
                  <Select id="quiz-difficulty" {...quizForm.register('difficulty')}>
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </Select>
                </div>
              </div>

              <Button
                type="submit"
                variant="gradient"
                className="w-full"
                disabled={quizMutation.isPending}
              >
                {quizMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {attachedFile ? 'Reading your material...' : 'Generating Quiz...'}
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    Generate Practice Quiz
                  </>
                )}
              </Button>
            </form>
          </SectionCard>

          <div className="space-y-4 lg:col-span-8">
            {quizMutation.isPending ? (
              <div className="space-y-4">
                {attachedFile && (
                  <div className="flex items-center gap-2 rounded-control border border-primary/25 bg-primary/[0.04] px-4 py-2.5 text-xs font-medium text-foreground">
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
                    <span>Reading your material ({attachedFile.name})...</span>
                  </div>
                )}
                <SkeletonCard lines={4} />
                <SkeletonCard lines={2} />
              </div>
            ) : quizMutation.isError ? (
              (() => {
                const errInfo = getFriendlyAiError(
                  quizMutation.error,
                  'Unable to create practice questions right now.',
                );
                return (
                  <ErrorState
                    title={errInfo.title}
                    description={errInfo.description}
                    onRetry={() => quizForm.handleSubmit((v) => quizMutation.mutate(v))()}
                  />
                );
              })()
            ) : !quizResult || quizSteps.length === 0 ? (
              <EmptyState
                icon={BookOpenCheck}
                title="Test yourself before exams"
                description="Upload study material, choose a subject, or enter a topic on the left to start an interactive one-question-at-a-time quiz."
              />
            ) : quizSummaryOpen ? (
              /* End-of-Quiz Score Summary */
              <Card className="shadow-orbit-md">
                <CardContent className="space-y-6 p-4 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <ProgressRing
                        value={scorePct}
                        size={80}
                        strokeWidth={7}
                        tone={scorePct >= 75 ? 'success' : scorePct >= 50 ? 'warning' : 'danger'}
                        label={`${scorePct}%`}
                      />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge variant="brand">Quiz Complete</Badge>
                          {quizResult.difficulty && (
                            <Badge variant="secondary" className="capitalize">
                              {quizResult.difficulty}
                            </Badge>
                          )}
                        </div>
                        <h3 className="mt-1.5 font-display text-lg font-bold">
                          {quizResult.subjectName || quizResult.topic || 'Practice Quiz'}
                        </h3>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          {correctCount} of {totalMcqs} MCQs correct · {quizResult.shortAnswers.length}{' '}
                          short-answer review{quizResult.shortAnswers.length === 1 ? '' : 's'}
                        </p>
                      </div>
                    </div>

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => void copyText('quiz', formatQuizMarkdown(quizResult))}
                    >
                      {copiedId === 'quiz' ? (
                        <Check className="h-3.5 w-3.5 text-success" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedId === 'quiz' ? 'Copied' : 'Copy Quiz'}
                    </Button>
                  </div>

                  <p className="rounded-control border bg-background/70 px-4 py-3 text-sm text-foreground">
                    {scorePct >= 80
                      ? 'Strong mastery — you are well prepared for exam speed.'
                      : scorePct >= 50
                        ? 'Solid foundation — review the missed questions or retry to lock in 100%.'
                        : 'Great diagnostic run — review the explanations and hit Retry to reinforce weak spots.'}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => setQuizSummaryOpen(false)}
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Review Questions
                      </Button>
                      <Button type="button" variant="outline" onClick={retryQuiz}>
                        <RotateCcw className="h-3.5 w-3.5" />
                        Retry
                      </Button>
                      <Button type="button" variant="gradient" onClick={startNewQuiz}>
                        <Sparkles className="h-3.5 w-3.5" />
                        New Quiz
                      </Button>
                    </div>

                    {logSessionSubject && (
                      <Link
                        to={`/productivity?log=1&subjectId=${logSessionSubject}&note=${encodeURIComponent(
                          logSessionNote,
                        )}`}
                      >
                        <Button type="button" variant="secondary">
                          <Clock className="h-3.5 w-3.5" />
                          Log a study session for this
                        </Button>
                      </Link>
                    )}
                  </div>
                </CardContent>
              </Card>
            ) : (
              /* Single Question Step Card */
              <div className="space-y-4">
                <Card className="shadow-orbit-sm">
                  <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="default" className="tabular-nums">
                        Question {quizStepIndex + 1} of {quizSteps.length}
                      </Badge>
                      {quizResult.subjectName && (
                        <Badge variant="secondary">{quizResult.subjectName}</Badge>
                      )}
                      {quizResult.topic && (
                        <span className="text-xs font-medium text-muted-foreground">
                          {quizResult.topic}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {answeredCount}/{totalMcqs} MCQs answered
                      </span>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => void copyText('quiz', formatQuizMarkdown(quizResult))}
                        aria-label="Copy entire quiz"
                      >
                        {copiedId === 'quiz' ? (
                          <Check className="h-3.5 w-3.5 text-success" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                {activeQuizStep?.kind === 'mcq' && (
                  <Card className="shadow-orbit-md">
                    <CardContent className="space-y-4 p-4 sm:p-5">
                      {(() => {
                        const q = activeQuizStep.item;
                        const chosen = selectedAnswers[q.id];
                        const isAnswered = chosen !== undefined;
                        const isUserCorrect = chosen === q.correctIndex;

                        return (
                          <>
                            <div className="flex items-start justify-between gap-3">
                              <div className="space-y-1">
                                <Badge variant="secondary">
                                  Multiple Choice {activeQuizStep.index + 1}
                                </Badge>
                                <p className="pt-1 font-display text-base font-semibold leading-snug">
                                  {q.question}
                                </p>
                              </div>
                              {isAnswered && (
                                <Badge variant={isUserCorrect ? 'success' : 'destructive'}>
                                  {isUserCorrect ? 'Correct' : 'Incorrect'}
                                </Badge>
                              )}
                            </div>

                            <div
                              role="radiogroup"
                              aria-label={`Options for question ${quizStepIndex + 1}`}
                              className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
                            >
                              {q.options.map((opt, optIdx) => {
                                const isSelected = chosen === optIdx;
                                const isCorrectOpt = optIdx === q.correctIndex;

                                return (
                                  <button
                                    key={optIdx}
                                    type="button"
                                    role="radio"
                                    aria-checked={isSelected}
                                    disabled={isAnswered}
                                    onClick={() =>
                                      setSelectedAnswers((prev) => ({
                                        ...prev,
                                        [q.id]: optIdx,
                                      }))
                                    }
                                    className={cn(
                                      'flex items-center justify-between gap-2 rounded-control border px-3.5 py-3 text-left text-xs font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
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
                              <div className="rounded-control border bg-muted/40 px-4 py-3 text-xs leading-relaxed text-muted-foreground">
                                <span className="font-semibold text-foreground">Explanation: </span>
                                <MarkdownContent content={q.explanation} inline className="text-xs" />
                              </div>
                            )}
                          </>
                        );
                      })()}
                    </CardContent>
                  </Card>
                )}

                {activeQuizStep?.kind === 'short' && (
                  <Card className="shadow-orbit-md">
                    <CardContent className="space-y-4 p-4 sm:p-5">
                      {(() => {
                        const q = activeQuizStep.item;
                        const revealed = Boolean(revealedShortIds[q.id]);
                        const answerText = q.modelAnswer || q.sampleAnswer || '';

                        return (
                          <>
                            <div className="flex flex-wrap items-start justify-between gap-3">
                              <div className="flex-1 space-y-1">
                                <Badge variant="secondary">
                                  Short Answer {activeQuizStep.index + 1}
                                </Badge>
                                <p className="pt-1 font-display text-base font-semibold leading-snug">
                                  {q.question}
                                </p>
                              </div>
                              <Button
                                type="button"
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
                                {revealed ? 'Hide Answer' : 'Reveal answer'}
                              </Button>
                            </div>

                            {revealed && (
                              <div className="space-y-2.5 rounded-control border bg-background/70 p-4 text-xs">
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-primary">
                                  Model Answer
                                </p>
                                <MarkdownContent content={answerText} />
                                {q.keyPoints.length > 0 && (
                                  <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
                                    {q.keyPoints.map((kp, kIdx) => (
                                      <li key={kIdx}>{kp}</li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                            )}
                          </>
                        );
                      })()}
                    </CardContent>
                  </Card>
                )}

                {/* Step Navigation */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={quizStepIndex === 0}
                    onClick={() => setQuizStepIndex((idx) => Math.max(0, idx - 1))}
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Previous
                  </Button>

                  <div className="flex items-center gap-1.5">
                    {quizSteps.map((step, idx) => {
                      const isDone =
                        step.kind === 'mcq'
                          ? selectedAnswers[step.item.id] !== undefined
                          : Boolean(revealedShortIds[step.item.id]);
                      return (
                        <button
                          key={step.item.id}
                          type="button"
                          aria-label={`Jump to question ${idx + 1}`}
                          onClick={() => setQuizStepIndex(idx)}
                          className={cn(
                            'h-2.5 rounded-full transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                            idx === quizStepIndex
                              ? 'w-6 bg-primary'
                              : isDone
                                ? 'w-2.5 bg-success'
                                : 'w-2.5 bg-muted-foreground/30 hover:bg-muted-foreground/50',
                          )}
                        />
                      );
                    })}
                  </div>

                  {quizStepIndex < quizSteps.length - 1 ? (
                    <Button
                      type="button"
                      variant="gradient"
                      onClick={() =>
                        setQuizStepIndex((idx) => Math.min(quizSteps.length - 1, idx + 1))
                      }
                    >
                      Next
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="gradient"
                      onClick={() => setQuizSummaryOpen(true)}
                    >
                      Finish &amp; View Score
                      <CheckCircle2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
