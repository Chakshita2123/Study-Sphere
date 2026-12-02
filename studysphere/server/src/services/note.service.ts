import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { PaginationMeta } from '@shared/types/api';
import type { NoteDto } from '@shared/types/domain';
import { NoteModel, toNoteDto } from '../models/Note';
import { SubjectModel } from '../models/Subject';
import { ApiError } from '../utils/ApiError';
import { buildPaginationMeta } from '../utils/apiResponse';
import type { ListNotesQuery, UploadNoteMetadataInput } from '../validators/note.validator';

const UPLOAD_ROOT = path.resolve(process.cwd(), 'uploads', 'notes');

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasPdfMagicBytes(buffer: Buffer): boolean {
  return buffer.length >= 5 && buffer.subarray(0, 5).toString('ascii') === '%PDF-';
}

function sanitizeDownloadFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_');
}

export async function listNotes(
  userId: string,
  query: ListNotesQuery,
): Promise<{ notes: NoteDto[]; meta: PaginationMeta }> {
  const filter: Record<string, unknown> = { userId };

  if (query.subjectId) {
    filter.subjectId = query.subjectId;
  }
  if (query.tag) {
    filter.tags = query.tag.toLowerCase();
  }
  if (query.q) {
    const regex = new RegExp(escapeRegex(query.q), 'i');
    filter.$or = [{ title: regex }, { tags: regex }, { originalFileName: regex }];
  }

  const skip = (query.page - 1) * query.limit;

  const [docs, total] = await Promise.all([
    NoteModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(query.limit),
    NoteModel.countDocuments(filter),
  ]);

  return {
    notes: docs.map(toNoteDto),
    meta: buildPaginationMeta(query.page, query.limit, total),
  };
}

export async function createNoteFromUpload(params: {
  userId: string;
  metadata: UploadNoteMetadataInput;
  file?: Express.Multer.File;
}): Promise<NoteDto> {
  const { userId, metadata, file } = params;

  if (!file) {
    throw ApiError.badRequest('A PDF file is required', [
      { field: 'file', message: 'Please attach a PDF file' },
    ]);
  }

  if (!hasPdfMagicBytes(file.buffer)) {
    throw ApiError.badRequest('Uploaded file is not a valid PDF document', [
      { field: 'file', message: 'File content must be a valid PDF' },
    ]);
  }

  const subjectExists = await SubjectModel.exists({ _id: metadata.subjectId, userId });
  if (!subjectExists) {
    throw ApiError.notFound('Subject not found', 'SUBJECT_NOT_FOUND');
  }

  await fs.mkdir(UPLOAD_ROOT, { recursive: true });
  const storedFileName = `${crypto.randomUUID()}.pdf`;
  const targetPath = path.resolve(UPLOAD_ROOT, storedFileName);

  await fs.writeFile(targetPath, file.buffer);

  try {
    const doc = await NoteModel.create({
      userId,
      subjectId: metadata.subjectId,
      title: metadata.title,
      tags: metadata.tags,
      originalFileName: file.originalname,
      storedFileName,
      mimeType: 'application/pdf',
      fileSizeBytes: file.size,
    });
    return toNoteDto(doc);
  } catch (error) {
    await fs.unlink(targetPath).catch(() => undefined);
    throw error;
  }
}

export async function getNoteFileForDownload(
  userId: string,
  noteId: string,
): Promise<{ filePath: string; fileName: string }> {
  const note = await NoteModel.findOne({ _id: noteId, userId }).lean();
  if (!note) {
    throw ApiError.notFound('Note not found', 'NOTE_NOT_FOUND');
  }

  const resolved = path.resolve(UPLOAD_ROOT, note.storedFileName);
  if (!resolved.startsWith(UPLOAD_ROOT + path.sep)) {
    throw ApiError.forbidden('Invalid file path');
  }

  try {
    await fs.access(resolved);
  } catch {
    throw ApiError.notFound('Uploaded PDF file is missing on server', 'FILE_MISSING');
  }

  return {
    filePath: resolved,
    fileName: sanitizeDownloadFilename(note.originalFileName),
  };
}

export async function deleteNote(
  userId: string,
  noteId: string,
): Promise<{ deleted: true }> {
  const note = await NoteModel.findOneAndDelete({ _id: noteId, userId });
  if (!note) {
    throw ApiError.notFound('Note not found', 'NOTE_NOT_FOUND');
  }

  const filePath = path.resolve(UPLOAD_ROOT, note.storedFileName);
  if (filePath.startsWith(UPLOAD_ROOT + path.sep)) {
    await fs.unlink(filePath).catch(() => undefined);
  }

  return { deleted: true };
}

export async function deleteNotesForSubject(
  userId: string,
  subjectId: string,
): Promise<void> {
  const notes = await NoteModel.find({ userId, subjectId })
    .select('storedFileName')
    .lean();
  if (notes.length === 0) return;

  await NoteModel.deleteMany({ userId, subjectId });
  await Promise.all(
    notes.map((n) => {
      const p = path.resolve(UPLOAD_ROOT, n.storedFileName);
      return p.startsWith(UPLOAD_ROOT + path.sep)
        ? fs.unlink(p).catch(() => undefined)
        : Promise.resolve();
    }),
  );
}
