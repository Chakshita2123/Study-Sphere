import { Router } from 'express';
import multer from 'multer';
import {
  deleteNoteController,
  downloadNoteController,
  listNotesController,
  uploadNoteController,
} from '../controllers/note.controller';
import { requireAuth } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import { ApiError } from '../utils/ApiError';
import { listNotesQuerySchema } from '../validators/note.validator';
import { idParamsSchema } from '../validators/subject.validator';

const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_PDF_BYTES,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const isPdfMime = file.mimetype === 'application/pdf';
    const isPdfExt = file.originalname.toLowerCase().endsWith('.pdf');
    if (!isPdfMime || !isPdfExt) {
      cb(ApiError.badRequest('Only PDF files (.pdf) are allowed'));
      return;
    }
    cb(null, true);
  },
});

const noteRouter = Router();

noteRouter.use(requireAuth);

noteRouter.get('/', validate({ query: listNotesQuerySchema }), listNotesController);
noteRouter.post('/', upload.single('file'), uploadNoteController);
noteRouter.get('/:id/download', validate({ params: idParamsSchema }), downloadNoteController);
noteRouter.delete('/:id', validate({ params: idParamsSchema }), deleteNoteController);

export { noteRouter };
