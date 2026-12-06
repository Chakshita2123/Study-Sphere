import { useMemo, useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  FileText,
  FolderOpen,
  Loader2,
  Plus,
  Search,
  Tag,
  Trash2,
  Upload,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import type { NoteDto, SubjectDto } from '@shared/types/domain';
import { ApiClientError } from '../api/client';
import {
  deleteNoteApi,
  listNotesApi,
  noteKeys,
  openNotePdfApi,
  uploadNoteApi,
} from '../api/notes.api';
import { listSubjectsApi, subjectKeys } from '../api/subjects.api';
import { LoadSampleDataAction } from '../components/onboarding/useSampleData';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { ConfirmDialog } from '../components/ui/confirm-dialog';
import { Dialog } from '../components/ui/dialog';
import { EmptyState } from '../components/ui/empty-state';
import { ErrorState } from '../components/ui/error-state';
import { Input, Label, Select } from '../components/ui/input';
import { PageHeader } from '../components/ui/page-header';
import { SkeletonCard } from '../components/ui/skeleton-card';
import { useToast } from '../components/ui/toast';
import { useAuth } from '../context/AuthContext';
import { cn } from '../lib/utils';

const MAX_PDF_BYTES = 10 * 1024 * 1024;

const uploadNoteSchema = z.object({
  subjectId: z.string().min(1, 'Select a subject'),
  title: z.string().trim().min(1, 'Enter a note title').max(140),
  tags: z.string().trim().max(200),
});

type UploadNoteFormValues = z.infer<typeof uploadNoteSchema>;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function NotesPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [uploadOpen, setUploadOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [openingNoteId, setOpeningNoteId] = useState<string | null>(null);
  const [noteToDelete, setNoteToDelete] = useState<NoteDto | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [filterSubjectId, setFilterSubjectId] = useState('');
  const [filterTag, setFilterTag] = useState('');
  const [page, setPage] = useState(1);

  const timeZone = user?.timezone || 'Asia/Kolkata';

  const subjectsQuery = useQuery({ queryKey: subjectKeys.all, queryFn: listSubjectsApi });
  const notesQuery = useQuery({
    queryKey: noteKeys.list({
      q: searchQuery.trim() || undefined,
      subjectId: filterSubjectId || undefined,
      tag: filterTag.trim() || undefined,
      page,
      limit: 12,
    }),
    queryFn: () =>
      listNotesApi({
        q: searchQuery.trim() || undefined,
        subjectId: filterSubjectId || undefined,
        tag: filterTag.trim() || undefined,
        page,
        limit: 12,
      }),
  });

  const subjects = useMemo(() => subjectsQuery.data ?? [], [subjectsQuery.data]);
  const subjectMap = useMemo(() => {
    const map = new Map<string, SubjectDto>();
    for (const s of subjects) map.set(s.id, s);
    return map;
  }, [subjects]);

  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    reset,
    formState: { errors },
  } = useForm<UploadNoteFormValues>({
    resolver: zodResolver(uploadNoteSchema),
    values: {
      subjectId: subjects[0]?.id ?? '',
      title: '',
      tags: '',
    },
  });

  const uploadMutation = useMutation({
    mutationFn: uploadNoteApi,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: noteKeys.all });
      toast({ variant: 'success', title: 'PDF note uploaded' });
      reset({ subjectId: subjects[0]?.id ?? '', title: '', tags: '' });
      setSelectedFile(null);
      setFileError(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setUploadOpen(false);
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Upload failed',
        description: err instanceof ApiClientError ? err.message : 'Please try again.',
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteNoteApi,
    onSuccess: () => {
      setNoteToDelete(null);
      void queryClient.invalidateQueries({ queryKey: noteKeys.all });
      toast({ variant: 'success', title: 'Note deleted' });
    },
    onError: (err) => {
      toast({
        variant: 'error',
        title: 'Failed to delete note',
        description: err instanceof ApiClientError ? err.message : 'Please try again.',
      });
    },
  });

  const handleFileChange = (file: File | null) => {
    setFileError(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setFileError('Only PDF files (.pdf) are allowed.');
      setSelectedFile(null);
      return;
    }
    if (file.size > MAX_PDF_BYTES) {
      setFileError('File exceeds the 10 MB size limit.');
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
    if (!getValues('title').trim()) {
      setValue('title', file.name.replace(/\.pdf$/i, ''), { shouldValidate: true });
    }
  };

  const onUploadSubmit = (values: UploadNoteFormValues) => {
    if (!selectedFile) {
      setFileError('Choose a PDF file to upload.');
      return;
    }
    uploadMutation.mutate({
      subjectId: values.subjectId,
      title: values.title,
      tags: values.tags,
      file: selectedFile,
    });
  };

  const handleOpenPdf = async (noteId: string, fileName: string) => {
    setOpeningNoteId(noteId);
    try {
      await openNotePdfApi(noteId, fileName);
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Could not open PDF',
        description: err instanceof ApiClientError ? err.message : 'Try again.',
      });
    } finally {
      setOpeningNoteId(null);
    }
  };

  const notes = notesQuery.data?.data ?? [];
  const meta = notesQuery.data?.meta;

  if (subjectsQuery.isLoading || notesQuery.isLoading) {
    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        <SkeletonCard lines={3} />
        <SkeletonCard lines={3} />
        <SkeletonCard lines={3} />
      </div>
    );
  }

  if (subjectsQuery.isError || notesQuery.isError) {
    return (
      <ErrorState
        title="Could not load Notes Library"
        description="Unable to fetch your uploaded PDF notes right now."
        onRetry={() => {
          void subjectsQuery.refetch();
          void notesQuery.refetch();
        }}
      />
    );
  }

  if (subjects.length === 0) {
    return (
      <EmptyState
        icon={FolderOpen}
        title="Add a subject to organize your PDF notes and handouts."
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
    <div className="space-y-6">
      <PageHeader
        eyebrow="Study Vault"
        title="Notes Library"
        description="Store and search your PDF lecture notes, cheat sheets, and handouts (up to 10 MB each)."
        actions={
          <Button variant="gradient" onClick={() => setUploadOpen(true)}>
            <Upload className="h-4 w-4" />
            Upload PDF
          </Button>
        }
      />

      {/* Search & Filters */}
      <Card>
        <CardContent className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-3 sm:p-5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by title, filename, or tag..."
              aria-label="Search notes"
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
            value={filterSubjectId}
            onChange={(e) => {
              setFilterSubjectId(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Subjects</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.code} — {s.name}
              </option>
            ))}
          </Select>

          <div className="relative flex gap-2">
            <div className="relative flex-1">
              <Tag className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Filter by tag (e.g., midsem)"
                aria-label="Filter by tag"
                className="pl-9"
                value={filterTag}
                onChange={(e) => {
                  setFilterTag(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            {(searchQuery || filterSubjectId || filterTag) && (
              <Button
                variant="ghost"
                className="h-10 shrink-0"
                onClick={() => {
                  setSearchQuery('');
                  setFilterSubjectId('');
                  setFilterTag('');
                  setPage(1);
                }}
              >
                Reset
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Notes Grid */}
      {notes.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="Keep your lecture slides, cheat sheets, and handouts in one vault."
          action={
            <Button variant="gradient" onClick={() => setUploadOpen(true)}>
              <Plus className="h-4 w-4" />
              Upload first PDF
            </Button>
          }
        />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {notes.map((note) => {
              const subj = subjectMap.get(note.subjectId);
              const uploadedLabel = new Intl.DateTimeFormat('en-IN', {
                timeZone,
                month: 'short',
                day: 'numeric',
              }).format(new Date(note.createdAt));
              const isOpening = openingNoteId === note.id;

              return (
                <Card
                  key={note.id}
                  className="flex h-full flex-col justify-between hover:shadow-orbit-md"
                >
                  <CardContent className="flex flex-1 flex-col justify-between space-y-4 p-4 sm:p-5">
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        {subj && (
                          <span className="inline-flex items-center gap-1.5 rounded-full border bg-background px-2.5 py-0.5 text-xs font-semibold">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: subj.color }}
                            />
                            {subj.code}
                          </span>
                        )}
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {formatBytes(note.fileSizeBytes)} · {uploadedLabel}
                        </span>
                      </div>

                      <div>
                        <h3 className="line-clamp-2 font-display text-base font-semibold leading-snug">
                          {note.title}
                        </h3>
                        <p className="mt-1 truncate text-xs text-muted-foreground">
                          {note.originalFileName}
                        </p>
                      </div>

                      {note.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {note.tags.map((tag) => (
                            <button
                              key={tag}
                              type="button"
                              onClick={() => {
                                setFilterTag(tag);
                                setPage(1);
                              }}
                              className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:text-primary"
                            >
                              #{tag}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t pt-3">
                      <Button
                        size="sm"
                        variant="outline"
                        className="flex-1"
                        disabled={isOpening}
                        onClick={() => void handleOpenPdf(note.id, note.originalFileName)}
                      >
                        {isOpening ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <ExternalLink className="h-3.5 w-3.5" />
                        )}
                        {isOpening ? 'Opening...' : 'Open PDF'}
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Delete ${note.title}`}
                        onClick={() => setNoteToDelete(note)}
                      >
                        <Trash2 className="h-4 w-4 text-red-700 dark:text-destructive" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {meta && meta.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
              <span className="tabular-nums">
                Page {meta.page} of {meta.totalPages} ({meta.total} notes)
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
        </>
      )}

      <Dialog
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title="Upload PDF Note"
        description="Attach a PDF document up to 10 MB with subject and search tags."
      >
        <form onSubmit={handleSubmit(onUploadSubmit)} className="space-y-4">
          <div>
            <Label htmlFor="note-subject">Subject</Label>
            <Select id="note-subject" {...register('subjectId')}>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} — {s.name}
                </option>
              ))}
            </Select>
            {errors.subjectId && (
              <p className="mt-1 text-xs text-red-700 dark:text-destructive">
                {errors.subjectId.message}
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="note-file">PDF File (max 10 MB)</Label>
            <Input
              ref={fileInputRef}
              id="note-file"
              type="file"
              accept="application/pdf,.pdf"
              onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
            />
            {selectedFile && (
              <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                Selected: {selectedFile.name} ({formatBytes(selectedFile.size)})
              </p>
            )}
            {fileError && (
              <p className="mt-1 text-xs text-red-700 dark:text-destructive">{fileError}</p>
            )}
          </div>

          <div>
            <Label htmlFor="note-title">Title</Label>
            <Input
              id="note-title"
              placeholder="e.g., Unit 3 Deadlocks & Semaphores"
              className={cn(
                errors.title &&
                  'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
              )}
              {...register('title')}
            />
            {errors.title && (
              <p className="mt-1 text-xs text-red-700 dark:text-destructive">
                {errors.title.message}
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="note-tags">Tags (comma-separated, optional)</Label>
            <Input
              id="note-tags"
              placeholder="e.g., midsem, unit3, slides"
              {...register('tags')}
            />
            {errors.tags && (
              <p className="mt-1 text-xs text-red-700 dark:text-destructive">
                {errors.tags.message}
              </p>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setUploadOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="gradient" disabled={uploadMutation.isPending}>
              {uploadMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Upload PDF
            </Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={Boolean(noteToDelete)}
        onClose={() => setNoteToDelete(null)}
        onConfirm={() => {
          if (noteToDelete) deleteMutation.mutate(noteToDelete.id);
        }}
        title={noteToDelete ? `Delete "${noteToDelete.title}"?` : 'Delete note?'}
        description="This permanently removes the PDF note from your StudySphere vault."
        confirmLabel="Delete Note"
        isPending={deleteMutation.isPending}
      />
    </div>
  );
}
