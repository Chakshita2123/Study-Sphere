import type { Request, Response } from 'express';
import {
  createNoteFromUpload,
  deleteNote,
  getNoteFileForDownload,
  listNotes,
} from '../services/note.service';
import { ApiError } from '../utils/ApiError';
import { sendSuccess } from '../utils/apiResponse';
import { asyncHandler } from '../utils/asyncHandler';
import {
  uploadNoteMetadataSchema,
  type ListNotesQuery,
} from '../validators/note.validator';

export const listNotesController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const query = req.query as unknown as ListNotesQuery;
  const { notes, meta } = await listNotes(req.user.id, query);
  sendSuccess(res, notes, { meta });
});

export const uploadNoteController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const metadata = uploadNoteMetadataSchema.parse(req.body);
  const note = await createNoteFromUpload({
    userId: req.user.id,
    metadata,
    file: req.file,
  });
  sendSuccess(res, note, { statusCode: 201, message: 'PDF note uploaded' });
});

export const downloadNoteController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const { filePath, fileName } = await getNoteFileForDownload(
    req.user.id,
    req.params.id as string,
  );
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${fileName}"`);
  res.sendFile(filePath);
});

export const deleteNoteController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const result = await deleteNote(req.user.id, req.params.id as string);
  sendSuccess(res, result, { message: 'Note deleted' });
});
