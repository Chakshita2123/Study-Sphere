import { Router } from 'express';
import {
  createSessionController,
  deleteSessionController,
  getSessionAnalyticsController,
  listSessionsController,
} from '../controllers/session.controller';
import { requireAuth } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import {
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
sessionRouter.delete('/:id', validate({ params: idParamsSchema }), deleteSessionController);

export { sessionRouter };
