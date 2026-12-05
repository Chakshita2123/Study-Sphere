import { useEffect, useId, useRef, useState } from 'react';
import {
  Camera,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Upload,
  X,
} from 'lucide-react';
import { cn } from '../../lib/utils';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { useToast } from '../ui/toast';

export const MAX_STUDY_MATERIAL_BYTES = 10 * 1024 * 1024; // 10 MB

const ACCEPTED_EXTENSIONS = new Set([
  '.pdf',
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.pptx',
  '.docx',
  '.txt',
]);

const ACCEPT_ATTR =
  '.pdf,.png,.jpg,.jpeg,.webp,.pptx,.docx,.txt,application/pdf,image/png,image/jpeg,image/webp,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain';

interface StudyMaterialDropzoneProps {
  file: File | null;
  onFileChange: (file: File | null) => void;
  disabled?: boolean;
}

function getFileExtension(name: string): string {
  const idx = name.lastIndexOf('.');
  return idx === -1 ? '' : name.slice(idx).toLowerCase();
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getFileTypeLabel(file: File): string {
  const ext = getFileExtension(file.name).replace('.', '').toUpperCase();
  if (ext) return ext;
  if (file.type.startsWith('image/')) return 'IMAGE';
  return 'FILE';
}

function isImageFile(file: File): boolean {
  const ext = getFileExtension(file.name);
  return file.type.startsWith('image/') || ext === '.png' || ext === '.jpg' || ext === '.jpeg' || ext === '.webp';
}

export function StudyMaterialDropzone({
  file,
  onFileChange,
  disabled = false,
}: StudyMaterialDropzoneProps) {
  const { toast } = useToast();
  const inputId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!file || !isImageFile(file)) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file]);

  const validateAndSelect = (candidate: File | null | undefined) => {
    if (!candidate) return;
    setLocalError(null);

    if (candidate.size === 0) {
      const msg = 'This file is empty. Please choose a non-empty study file.';
      setLocalError(msg);
      toast({ variant: 'error', title: 'Empty file', description: msg });
      return;
    }

    if (candidate.size > MAX_STUDY_MATERIAL_BYTES) {
      const msg = 'File exceeds the 10 MB upload limit. Please compress or split it first.';
      setLocalError(msg);
      toast({ variant: 'error', title: 'File too large', description: msg });
      return;
    }

    const ext = getFileExtension(candidate.name);
    if (!ACCEPTED_EXTENSIONS.has(ext)) {
      const msg = 'Unsupported file type. Upload a PDF, PNG, JPG, WEBP, PPTX, DOCX, or TXT file.';
      setLocalError(msg);
      toast({ variant: 'error', title: 'Unsupported file type', description: msg });
      return;
    }

    onFileChange(candidate);
  };

  const handleRemove = () => {
    setLocalError(null);
    onFileChange(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
    if (cameraInputRef.current) cameraInputRef.current.value = '';
  };

  const renderIcon = (selected: File) => {
    const ext = getFileExtension(selected.name);
    if (ext === '.pptx') return <FileSpreadsheet className="h-5 w-5 text-primary" />;
    if (ext === '.txt') return <FileCode2 className="h-5 w-5 text-primary" />;
    if (isImageFile(selected)) return <ImageIcon className="h-5 w-5 text-primary" />;
    return <FileText className="h-5 w-5 text-primary" />;
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <label htmlFor={inputId} className="text-xs font-semibold text-foreground">
          Study Material <span className="font-normal text-muted-foreground">(optional · max 10 MB)</span>
        </label>
        {file && (
          <button
            type="button"
            onClick={handleRemove}
            disabled={disabled}
            className="text-xs font-medium text-muted-foreground hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            Clear file
          </button>
        )}
      </div>

      <input
        id={inputId}
        ref={fileInputRef}
        type="file"
        accept={ACCEPT_ATTR}
        disabled={disabled}
        className="sr-only"
        onChange={(e) => {
          validateAndSelect(e.target.files?.[0]);
        }}
      />

      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        disabled={disabled}
        aria-label="Capture photo of study notes"
        className="sr-only"
        onChange={(e) => {
          validateAndSelect(e.target.files?.[0]);
        }}
      />

      {!file ? (
        <div
          onDragEnter={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (!disabled) setIsDragging(true);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (!disabled) setIsDragging(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDragging(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDragging(false);
            if (!disabled) {
              validateAndSelect(e.dataTransfer.files?.[0]);
            }
          }}
          className={cn(
            'rounded-card border border-dashed bg-background/60 p-4 text-center transition-colors duration-150 sm:p-5',
            isDragging ? 'border-primary bg-primary/[0.06]' : 'border-border hover:border-primary/45',
            disabled && 'pointer-events-none opacity-60',
          )}
        >
          <div className="mx-auto mb-2 flex h-9 w-9 items-center justify-center rounded-control bg-primary/10 text-primary">
            <Upload className="h-4 w-4" />
          </div>
          <p className="text-xs font-medium text-foreground">
            Drag &amp; drop notes, slides, or a photo here
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            PDF, PNG, JPG, WEBP, PPTX, DOCX, or TXT · processed in memory only
          </p>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="h-3.5 w-3.5" />
              Browse File
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={disabled}
              onClick={() => cameraInputRef.current?.click()}
              className="sm:hidden"
            >
              <Camera className="h-3.5 w-3.5" />
              Take Photo
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3 rounded-control border bg-background/80 p-3">
          <div className="flex min-w-0 items-center gap-3">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt={`Preview of ${file.name}`}
                className="h-11 w-11 shrink-0 rounded-control border object-cover"
              />
            ) : (
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-control border bg-primary/10">
                {renderIcon(file)}
              </div>
            )}

            <div className="min-w-0 space-y-1">
              <p className="truncate text-xs font-semibold text-foreground">{file.name}</p>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground tabular-nums">
                <Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
                  {getFileTypeLabel(file)}
                </Badge>
                <span>{formatFileSize(file.size)}</span>
              </div>
            </div>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={disabled}
            onClick={handleRemove}
            aria-label="Remove attached material"
            title="Remove file"
          >
            <X className="h-4 w-4 text-muted-foreground hover:text-destructive" />
          </Button>
        </div>
      )}

      {localError && (
        <p role="alert" className="text-xs text-red-700 dark:text-destructive">
          {localError}
        </p>
      )}
    </div>
  );
}
