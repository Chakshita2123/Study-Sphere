import { Router } from 'express';
import {
  createInterruptionController,
  createSessionController,
  deleteSessionController,
  getSessionAnalyticsController,
  listSessionsController,
} from '../controllers/session.controller';
import { requireAuth } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import {
  createInterruptionSchema,
  createSessionSchema,
  listSessionsQuerySchema,
  sessionAnalyticsQuerySchema,
} from '../validators/session.validator';
import { idParamsSchema } from '../validators/subject.validator';

const sessionRouter = Router();

sessionRouter.use(requireAuth);

sessionRouter.get(
  '/analytics',
  validate({ query: sessionAnalyticsQuerySchema }),
  getSessionAnalyticsController,
);
sessionRouter.get('/', validate({ query: listSessionsQuerySchema }), listSessionsController);
sessionRouter.post('/', validate({ body: createSessionSchema }), createSessionController);
sessionRouter.post(
  '/interruptions',
  validate({ body: createInterruptionSchema }),
  createInterruptionController,
);
sessionRouter.delete('/:id', validate({ params: idParamsSchema }), deleteSessionController);

export { sessionRouter };
