import { Router } from 'express';
import {
  generatePlanController,
  getTodayPlanController,
  listPlansController,
  replanController,
  updateBlockStatusController,
} from '../controllers/plan.controller';
import { requireAuth } from '../middlewares/auth.middleware';
import { aiRateLimiter } from '../middlewares/rateLimit.middleware';
import { validate } from '../middlewares/validate.middleware';
import {
  generatePlanSchema,
  listPlansQuerySchema,
  planBlockParamsSchema,
  replanSchema,
  updateBlockStatusSchema,
} from '../validators/plan.validator';
import { idParamsSchema } from '../validators/subject.validator';

const planRouter = Router();

planRouter.use(requireAuth);

planRouter.get('/today', getTodayPlanController);
planRouter.get('/', validate({ query: listPlansQuerySchema }), listPlansController);
planRouter.post(
  '/generate',
  aiRateLimiter,
  validate({ body: generatePlanSchema }),
  generatePlanController,
);
planRouter.post(
  '/:id/replan',
  aiRateLimiter,
  validate({ params: idParamsSchema, body: replanSchema }),
  replanController,
);
planRouter.patch(
  '/:id/blocks/:blockId',
  validate({ params: planBlockParamsSchema, body: updateBlockStatusSchema }),
  updateBlockStatusController,
);

export { planRouter };
