import { Router, type RequestHandler } from 'express';
import multer from 'multer';
import {
  explainTopicController,
  generateQuizController,
  summarizeTextController,
} from '../controllers/ai.controller';
import { requireAuth } from '../middlewares/auth.middleware';
import { aiRateLimiter } from '../middlewares/rateLimit.middleware';
import { validate } from '../middlewares/validate.middleware';
import { MAX_MATERIAL_BYTES } from '../services/aiMaterial.service';
import {
  aiExplainBodySchema,
  aiQuizBodySchema,
  aiSummarizeBodySchema,
} from '../validators/ai.validator';

const materialUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_MATERIAL_BYTES,
    files: 1,
  },
});

const optionalMaterialUpload: RequestHandler = (req, res, next) => {
  if (req.is('multipart/form-data')) {
    materialUpload.single('file')(req, res, next);
    return;
  }
  next();
};

const aiRouter = Router();

aiRouter.use(requireAuth, aiRateLimiter);

aiRouter.post(
  '/explain',
  optionalMaterialUpload,
  validate({ body: aiExplainBodySchema }),
  explainTopicController,
);
aiRouter.post(
  '/summarize',
  optionalMaterialUpload,
  validate({ body: aiSummarizeBodySchema }),
  summarizeTextController,
);
aiRouter.post(
  '/quiz',
  optionalMaterialUpload,
  validate({ body: aiQuizBodySchema }),
  generateQuizController,
);

export { aiRouter };
