import { useMemo, useRef, useState } from 'react';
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
import { Link } from 'react-router-dom';
import type { SubjectDto } from '@shared/types/domain';
import { ApiClientError } from '../api/client';
import {
  deleteNoteApi,
  listNotesApi,
  noteKeys,
  openNotePdfApi,
  uploadNoteApi,
} from '../api/notes.api';
import { listSubjectsApi, subjectKeys } from '../api/subjects.api';
import { Badge } from '../components/ui/badge';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { Dialog } from '../components/ui/dialog';
import { EmptyState } from '../components/ui/empty-state';
import { Input, Label, Select } from '../components/ui/input';
import { CardSkeleton } from '../components/ui/skeleton';
import { useToast } from '../components/ui/toast';
import { useAuth } from '../context/AuthContext';

const MAX_PDF_BYTES = 10 * 1024 * 1024;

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
  const [uploadSubjectId, setUploadSubjectId] = useState('');
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadTags, setUploadTags] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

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

  const subjects = subjectsQuery.data ?? [];
  const subjectMap = useMemo(() => {
    const map = new Map<string, SubjectDto>();
    for (const s of subjects) map.set(s.id, s);
    return map;
  }, [subjects]);

  const effectiveUploadSubjectId = uploadSubjectId || subjects[0]?.id || '';

  const uploadMutation = useMutation({
    mutationFn: uploadNoteApi,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: noteKeys.all });
      toast({ variant: 'success', title: 'PDF note uploaded' });
      setUploadTitle('');
      setUploadTags('');
      setSelectedFile(null);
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
      void queryClient.invalidateQueries({ queryKey: noteKeys.all });
      toast({ variant: 'success', title: 'Note deleted' });
    },
  });

  const handleFileChange = (file: File | null) => {
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      toast({ variant: 'error', title: 'Only PDF files (.pdf) are allowed' });
      return;
    }
    if (file.size > MAX_PDF_BYTES) {
      toast({ variant: 'error', title: 'File exceeds 10 MB limit' });
      return;
    }
    setSelectedFile(file);
    if (!uploadTitle.trim()) {
      setUploadTitle(file.name.replace(/\.pdf$/i, ''));
    }
  };

  const handleUploadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveUploadSubjectId || !selectedFile || !uploadTitle.trim()) {
      toast({ variant: 'error', title: 'Select a subject, title, and PDF file' });
      return;
    }
    uploadMutation.mutate({
      subjectId: effectiveUploadSubjectId,
      title: uploadTitle.trim(),
      tags: uploadTags,
      file: selectedFile,
    });
  };

  const handleOpenPdf = async (noteId: string, fileName: string) => {
    try {
      await openNotePdfApi(noteId, fileName);
    } catch (err) {
      toast({
        variant: 'error',
        title: 'Could not open PDF',
        description: err instanceof ApiClientError ? err.message : 'Try again.',
      });
    }
  };

  const notes = notesQuery.data?.data ?? [];
  const meta = notesQuery.data?.meta;

  if (subjectsQuery.isLoading || notesQuery.isLoading) {
    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        <CardSkeleton />
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  if (subjects.length === 0) {
    return (
      <EmptyState
        icon={FolderOpen}
        title="Add your subjects first"
        description="PDF notes are organized by subject and searchable by title or tag."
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
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Notes Library</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            Store and search your PDF lecture notes, cheat sheets, and handouts (up to 10 MB each).
          </p>
        </div>

        <Button onClick={() => setUploadOpen(true)}>
          <Upload className="h-4 w-4" />
          Upload PDF
        </Button>
      </div>

      {/* Search & Filters */}
      <Card>
        <CardContent className="grid grid-cols-1 gap-3 p-4 sm:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by title, filename, or tag..."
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
                size="sm"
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
          title="No PDF notes found"
          description="Upload syllabus slides, handwritten scans, or summary PDFs to keep them searchable."
          action={
            <Button onClick={() => setUploadOpen(true)}>
              <Plus className="h-4 w-4" />
              Upload First PDF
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

              return (
                <Card key={note.id} className="flex flex-col justify-between">
                  <CardContent className="space-y-3 p-5">
                    <div className="flex items-start justify-between gap-2">
                      {subj && (
                        <Badge
                          variant="outline"
                          style={{ borderColor: subj.color, color: subj.color }}
                        >
                          {subj.code}
                        </Badge>
                      )}
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {formatBytes(note.fileSizeBytes)} · {uploadedLabel}
                      </span>
                    </div>

                    <div>
                      <h3 className="line-clamp-2 text-base font-semibold">{note.title}</h3>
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
                            className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground hover:text-primary"
                          >
                            #{tag}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="flex-1"
                        onClick={() => void handleOpenPdf(note.id, note.originalFileName)}
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Open PDF
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label={`Delete ${note.title}`}
                        onClick={() => deleteMutation.mutate(note.id)}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {meta && meta.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs text-muted-foreground">
              <span>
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
        <form onSubmit={handleUploadSubmit} className="space-y-4">
          <div>
            <Label htmlFor="note-subject">Subject</Label>
            <Select
              id="note-subject"
              value={effectiveUploadSubjectId}
              onChange={(e) => setUploadSubjectId(e.target.value)}
            >
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} — {s.name}
                </option>
              ))}
            </Select>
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
              <p className="mt-1 text-xs text-muted-foreground">
                Selected: {selectedFile.name} ({formatBytes(selectedFile.size)})
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="note-title">Title</Label>
            <Input
              id="note-title"
              placeholder="e.g., Unit 3 Deadlocks & Semaphores"
              value={uploadTitle}
              onChange={(e) => setUploadTitle(e.target.value)}
            />
          </div>

          <div>
            <Label htmlFor="note-tags">Tags (comma-separated, optional)</Label>
            <Input
              id="note-tags"
              placeholder="e.g., midsem, unit3, slides"
              value={uploadTags}
              onChange={(e) => setUploadTags(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setUploadOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={uploadMutation.isPending}>
              {uploadMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Upload PDF
            </Button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
