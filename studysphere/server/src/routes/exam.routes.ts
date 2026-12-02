import { Router } from 'express';
import {
  createExamController,
  deleteExamController,
  listExamsController,
  updateExamController,
} from '../controllers/exam.controller';
import { requireAuth } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import { createExamSchema, listExamsQuerySchema, updateExamSchema } from '../validators/exam.validator';
import { idParamsSchema } from '../validators/subject.validator';

const examRouter = Router();

examRouter.use(requireAuth);

examRouter.get('/', validate({ query: listExamsQuerySchema }), listExamsController);
examRouter.post('/', validate({ body: createExamSchema }), createExamController);
examRouter.patch(
  '/:id',
  validate({ params: idParamsSchema, body: updateExamSchema }),
  updateExamController,
);
examRouter.delete('/:id', validate({ params: idParamsSchema }), deleteExamController);

export { examRouter };
