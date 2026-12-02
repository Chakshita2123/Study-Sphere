import { useState } from 'react';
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
  Sparkles,
} from 'lucide-react';
import { Link } from 'react-router-dom';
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { EmptyState } from '../components/ui/empty-state';
import { Input, Label, Select, Textarea } from '../components/ui/input';
import { useToast } from '../components/ui/toast';
import { cn } from '../lib/utils';

type AssistantTab = 'explain' | 'summarize' | 'quiz';

export function AiAssistantPage() {
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState<AssistantTab>('explain');

  const subjectsQuery = useQuery({ queryKey: subjectKeys.all, queryFn: listSubjectsApi });
  const subjects = subjectsQuery.data ?? [];

  // Explain state
  const [explainSubjectId, setExplainSubjectId] = useState('');
  const [topic, setTopic] = useState('');
  const [level, setLevel] = useState<'beginner' | 'intermediate' | 'exam_prep'>('intermediate');
  const [explainResult, setExplainResult] = useState<AiExplainResult | null>(null);

  // Summarize state
  const [sumSubjectId, setSumSubjectId] = useState('');
  const [sumText, setSumText] = useState('');
  const [sumFormat, setSumFormat] = useState<'bullets' | 'cornell' | 'quick_revision'>('bullets');
  const [sumResult, setSumResult] = useState<AiSummarizeResult | null>(null);

  // Quiz state
  const [quizSubjectId, setQuizSubjectId] = useState('');
  const [quizTopic, setQuizTopic] = useState('');
  const [mcqCount, setMcqCount] = useState(4);
  const [shortAnswerCount, setShortAnswerCount] = useState(2);
  const [quizResult, setQuizResult] = useState<AiQuizResult | null>(null);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [quizChecked, setQuizChecked] = useState(false);
  const [revealedShortIds, setRevealedShortIds] = useState<Record<string, boolean>>({});

  const effectiveQuizSubjectId = quizSubjectId || subjects[0]?.id || '';

  const explainMutation = useMutation({
    mutationFn: explainTopicApi,
    onSuccess: (data) => setExplainResult(data),
    onError: (err) =>
      toast({
        variant: 'error',
        title: 'Explain failed',
        description: err instanceof ApiClientError ? err.message : 'Please try again.',
      }),
  });

  const summarizeMutation = useMutation({
    mutationFn: summarizeTextApi,
    onSuccess: (data) => setSumResult(data),
    onError: (err) =>
      toast({
        variant: 'error',
        title: 'Summarize failed',
        description: err instanceof ApiClientError ? err.message : 'Please try again.',
      }),
  });

  const quizMutation = useMutation({
    mutationFn: generateQuizApi,
    onSuccess: (data) => {
      setQuizResult(data);
      setSelectedAnswers({});
      setQuizChecked(false);
      setRevealedShortIds({});
    },
    onError: (err) =>
      toast({
        variant: 'error',
        title: 'Quiz generation failed',
        description: err instanceof ApiClientError ? err.message : 'Please try again.',
      }),
  });

  const handleExplainSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (topic.trim().length < 2) {
      toast({ variant: 'error', title: 'Enter a topic to explain' });
      return;
    }
    explainMutation.mutate({
      subjectId: explainSubjectId || undefined,
      topic: topic.trim(),
      level,
    });
  };

  const handleSummarizeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (sumText.trim().length < 40) {
      toast({ variant: 'error', title: 'Paste at least 40 characters of notes to summarize' });
      return;
    }
    summarizeMutation.mutate({
      subjectId: sumSubjectId || undefined,
      text: sumText.trim(),
      format: sumFormat,
    });
  };

  const handleQuizSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveQuizSubjectId) {
      toast({ variant: 'error', title: 'Add a subject first to generate a quiz' });
      return;
    }
    quizMutation.mutate({
      subjectId: effectiveQuizSubjectId,
      topic: quizTopic.trim() || undefined,
      mcqCount,
      shortAnswerCount,
    });
  };

  const mcqScore = quizResult
    ? quizResult.mcqs.filter((q) => selectedAnswers[q.id] === q.correctIndex).length
    : 0;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">AI Study Assistant</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Powered securely via Gemini on the backend — explain tough concepts, condense notes,
          and practice exam questions.
        </p>
      </div>

      {/* Tabs */}
      <div className="inline-flex flex-wrap gap-1 rounded-xl border bg-card p-1">
        {[
          { id: 'explain' as const, label: 'Explain Topic', icon: Lightbulb },
          { id: 'summarize' as const, label: 'Summarize Notes', icon: FileText },
          { id: 'quiz' as const, label: 'Practice Quiz', icon: HelpCircle },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition',
                active
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Explain Tab */}
      {activeTab === 'explain' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-5 lg:self-start">
            <CardHeader>
              <CardTitle>Concept Explainer</CardTitle>
              <CardDescription>
                Get an intuitive explanation, key points, example, and common exam trap.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleExplainSubmit} className="space-y-4">
                <div>
                  <Label htmlFor="exp-subject">Subject Context (optional)</Label>
                  <Select
                    id="exp-subject"
                    value={explainSubjectId}
                    onChange={(e) => setExplainSubjectId(e.target.value)}
                  >
                    <option value="">General / Any Subject</option>
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.code} — {s.name}
                      </option>
                    ))}
                  </Select>
                </div>

                <div>
                  <Label htmlFor="exp-topic">Topic or Concept</Label>
                  <Input
                    id="exp-topic"
                    placeholder="e.g., Banker's Algorithm for Deadlock Avoidance"
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                  />
                </div>

                <div>
                  <Label htmlFor="exp-level">Depth</Label>
                  <Select
                    id="exp-level"
                    value={level}
                    onChange={(e) =>
                      setLevel(e.target.value as 'beginner' | 'intermediate' | 'exam_prep')
                    }
                  >
                    <option value="beginner">Beginner (intuitive basics)</option>
                    <option value="intermediate">Intermediate (college standard)</option>
                    <option value="exam_prep">Exam Prep (concise &amp; high-yield)</option>
                  </Select>
                </div>

                <Button type="submit" className="w-full" disabled={explainMutation.isPending}>
                  {explainMutation.isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Generating Explanation...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Explain Topic
                    </>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>

          <div className="lg:col-span-7">
            {!explainResult ? (
              <EmptyState
                icon={Lightbulb}
                title="Ask about any syllabus topic"
                description="Pick a subject and enter a concept to get structured study notes."
              />
            ) : (
              <Card>
                <CardHeader>
                  <div className="flex flex-wrap items-center gap-2">
                    {explainResult.subjectName && (
                      <Badge variant="secondary">{explainResult.subjectName}</Badge>
                    )}
                    <Badge>{level.replace('_', ' ')}</Badge>
                  </div>
                  <CardTitle className="mt-2">{explainResult.topic}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-5">
                  <p className="whitespace-pre-line text-sm leading-relaxed">
                    {explainResult.explanation}
                  </p>

                  <div>
                    <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Key Takeaways
                    </h4>
                    <ul className="list-disc space-y-1.5 pl-5 text-sm">
                      {explainResult.keyPoints.map((pt, idx) => (
                        <li key={idx}>{pt}</li>
                      ))}
                    </ul>
                  </div>

                  {explainResult.example && (
                    <div className="rounded-xl border bg-muted/40 p-3.5 text-sm">
                      <p className="mb-1 text-xs font-semibold uppercase text-primary">Example</p>
                      <p className="whitespace-pre-line">{explainResult.example}</p>
                    </div>
                  )}

                  {explainResult.commonMistake && (
                    <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 text-sm">
                      <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase text-amber-700 dark:text-amber-300">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Common Exam Mistake
                      </p>
                      <p>{explainResult.commonMistake}</p>
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}

      {/* Summarize Tab */}
      {activeTab === 'summarize' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-5 lg:self-start">
            <CardHeader>
              <CardTitle>Notes Summarizer</CardTitle>
              <CardDescription>
                Paste lecture slides, articles, or textbook paragraphs for a crisp summary.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSummarizeSubmit} className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="sum-subject">Subject (optional)</Label>
                    <Select
                      id="sum-subject"
                      value={sumSubjectId}
                      onChange={(e) => setSumSubjectId(e.target.value)}
                    >
                      <option value="">Any Subject</option>
                      {subjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.code}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div>
                    <Label htmlFor="sum-format">Style</Label>
                    <Select
                      id="sum-format"
                      value={sumFormat}
                      onChange={(e) =>
                        setSumFormat(
                          e.target.value as 'bullets' | 'cornell' | 'quick_revision',
                        )
                      }
                    >
                      <option value="bullets">Bullet Points</option>
                      <option value="quick_revision">Quick Revision</option>
                      <option value="cornell">Cornell Notes</option>
                    </Select>
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <Label htmlFor="sum-text" className="mb-0">
                      Pasted Study Text
                    </Label>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {sumText.length}/15000
                    </span>
                  </div>
                  <Textarea
                    id="sum-text"
                    rows={8}
                    placeholder="Paste lecture notes or reading material here (min 40 characters)..."
                    value={sumText}
                    onChange={(e) => setSumText(e.target.value)}
                  />
                </div>

                <Button type="submit" className="w-full" disabled={summarizeMutation.isPending}>
                  {summarizeMutation.isPending ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Summarizing...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Summarize Notes
                    </>
                  )}
                </Button>
              </form>
            </CardContent>
          </Card>

          <div className="lg:col-span-7">
            {!sumResult ? (
              <EmptyState
                icon={FileText}
                title="Paste notes to distill key takeaways"
                description="Get a concise synthesis, key takeaways, and key terms for fast revision."
              />
            ) : (
              <Card>
                <CardHeader>
                  <CardTitle>Summary &amp; Key Terms</CardTitle>
                </CardHeader>
                <CardContent className="space-y-5">
                  <p className="text-sm leading-relaxed">{sumResult.summary}</p>

                  <div>
                    <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Key Takeaways
                    </h4>
                    <ul className="list-disc space-y-1.5 pl-5 text-sm">
                      {sumResult.keyTakeaways.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>

                  {sumResult.termsToRemember.length > 0 && (
                    <div>
                      <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Terms to Remember
                      </h4>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {sumResult.termsToRemember.map((t, idx) => (
                          <div key={idx} className="rounded-xl border bg-muted/40 p-3 text-xs">
                            <p className="font-semibold text-foreground">{t.term}</p>
                            <p className="mt-1 text-muted-foreground">{t.definition}</p>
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

      {/* Quiz Tab */}
      {activeTab === 'quiz' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Card className="lg:col-span-4 lg:self-start">
            <CardHeader>
              <CardTitle>Practice Quiz Generator</CardTitle>
              <CardDescription>
                Generate MCQs and short-answer questions for any of your subjects.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {subjects.length === 0 ? (
                <div className="space-y-3 text-sm text-muted-foreground">
                  <p>Add at least one subject first to generate subject-targeted quizzes.</p>
                  <Link to="/attendance">
                    <Button size="sm">Add Subject</Button>
                  </Link>
                </div>
              ) : (
                <form onSubmit={handleQuizSubmit} className="space-y-4">
                  <div>
                    <Label htmlFor="quiz-subject">Subject</Label>
                    <Select
                      id="quiz-subject"
                      value={effectiveQuizSubjectId}
                      onChange={(e) => setQuizSubjectId(e.target.value)}
                    >
                      {subjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.code} — {s.name}
                        </option>
                      ))}
                    </Select>
                  </div>

                  <div>
                    <Label htmlFor="quiz-topic">Focus Topic (optional)</Label>
                    <Input
                      id="quiz-topic"
                      placeholder="e.g., B+ Trees & Indexing"
                      value={quizTopic}
                      onChange={(e) => setQuizTopic(e.target.value)}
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
                        value={mcqCount}
                        onChange={(e) => setMcqCount(Number(e.target.value))}
                      />
                    </div>
                    <div>
                      <Label htmlFor="quiz-sa">Short Answer (1–6)</Label>
                      <Input
                        id="quiz-sa"
                        type="number"
                        min={1}
                        max={6}
                        value={shortAnswerCount}
                        onChange={(e) => setShortAnswerCount(Number(e.target.value))}
                      />
                    </div>
                  </div>

                  <Button type="submit" className="w-full" disabled={quizMutation.isPending}>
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
            </CardContent>
          </Card>

          <div className="space-y-4 lg:col-span-8">
            {!quizResult ? (
              <EmptyState
                icon={BookOpenCheck}
                title="Test yourself before exams"
                description="Choose a subject and generate an interactive MCQ + short-answer quiz."
              />
            ) : (
              <>
                <Card>
                  <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                    <div>
                      <p className="text-sm font-semibold">{quizResult.subjectName}</p>
                      <p className="text-xs text-muted-foreground">
                        {quizResult.topic || 'Core subject concepts'} · {quizResult.mcqs.length}{' '}
                        MCQs + {quizResult.shortAnswers.length} Short Answer
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {quizChecked && (
                        <Badge variant="success">
                          Score: {mcqScore}/{quizResult.mcqs.length}
                        </Badge>
                      )}
                      <Button
                        size="sm"
                        onClick={() => setQuizChecked(true)}
                        disabled={quizChecked}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Check MCQs
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                {/* MCQs */}
                {quizResult.mcqs.map((q, idx) => {
                  const chosen = selectedAnswers[q.id];
                  return (
                    <Card key={q.id}>
                      <CardContent className="space-y-3 p-5">
                        <p className="text-sm font-semibold">
                          Q{idx + 1}. {q.question}
                        </p>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {q.options.map((opt, optIdx) => {
                            const isSelected = chosen === optIdx;
                            const isCorrect = optIdx === q.correctIndex;
                            return (
                              <button
                                key={optIdx}
                                type="button"
                                disabled={quizChecked}
                                onClick={() =>
                                  setSelectedAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                                }
                                className={cn(
                                  'rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition',
                                  !quizChecked &&
                                    (isSelected
                                      ? 'border-primary bg-primary/10 text-primary'
                                      : 'hover:bg-muted'),
                                  quizChecked &&
                                    isCorrect &&
                                    'border-emerald-500 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
                                  quizChecked &&
                                    isSelected &&
                                    !isCorrect &&
                                    'border-destructive bg-destructive/15 text-destructive',
                                )}
                              >
                                {opt}
                              </button>
                            );
                          })}
                        </div>
                        {quizChecked && (
                          <p className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
                            <span className="font-semibold text-foreground">Explanation:</span>{' '}
                            {q.explanation}
                          </p>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}

                {/* Short Answer */}
                {quizResult.shortAnswers.map((q, idx) => {
                  const revealed = Boolean(revealedShortIds[q.id]);
                  return (
                    <Card key={q.id}>
                      <CardContent className="space-y-3 p-5">
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-sm font-semibold">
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
                            {revealed ? 'Hide' : 'Reveal'}
                          </Button>
                        </div>

                        {revealed && (
                          <div className="space-y-2 rounded-xl border bg-muted/40 p-3.5 text-xs">
                            <p className="text-sm">{q.sampleAnswer}</p>
                            <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
                              {q.keyPoints.map((kp, kIdx) => (
                                <li key={kIdx}>{kp}</li>
                              ))}
                            </ul>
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
