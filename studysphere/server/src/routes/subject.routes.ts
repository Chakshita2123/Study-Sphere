import { Router } from 'express';
import {
  createSubjectController,
  deleteSubjectController,
  listSubjectsController,
  updateSubjectController,
} from '../controllers/subject.controller';
import { requireAuth } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import {
  createSubjectSchema,
  idParamsSchema,
  updateSubjectSchema,
} from '../validators/subject.validator';

const subjectRouter = Router();

subjectRouter.use(requireAuth);

subjectRouter.get('/', listSubjectsController);
subjectRouter.post('/', validate({ body: createSubjectSchema }), createSubjectController);
subjectRouter.patch(
  '/:id',
  validate({ params: idParamsSchema, body: updateSubjectSchema }),
  updateSubjectController,
);
subjectRouter.delete('/:id', validate({ params: idParamsSchema }), deleteSubjectController);

export { subjectRouter };
