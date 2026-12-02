import { Router } from 'express';
import {
  explainTopicController,
  generateQuizController,
  summarizeTextController,
} from '../controllers/ai.controller';
import { requireAuth } from '../middlewares/auth.middleware';
import { aiRateLimiter } from '../middlewares/rateLimit.middleware';
import { validate } from '../middlewares/validate.middleware';
import {
  aiExplainBodySchema,
  aiQuizBodySchema,
  aiSummarizeBodySchema,
} from '../validators/ai.validator';

const aiRouter = Router();

aiRouter.use(requireAuth, aiRateLimiter);

aiRouter.post('/explain', validate({ body: aiExplainBodySchema }), explainTopicController);
aiRouter.post('/summarize', validate({ body: aiSummarizeBodySchema }), summarizeTextController);
aiRouter.post('/quiz', validate({ body: aiQuizBodySchema }), generateQuizController);

export { aiRouter };
