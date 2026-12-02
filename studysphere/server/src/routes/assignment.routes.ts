import { Router } from 'express';
import {
  createAssignmentController,
  deleteAssignmentController,
  listAssignmentsController,
  updateAssignmentController,
} from '../controllers/assignment.controller';
import { requireAuth } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import {
  createAssignmentSchema,
  listAssignmentsQuerySchema,
  updateAssignmentSchema,
} from '../validators/assignment.validator';
import { idParamsSchema } from '../validators/subject.validator';

const assignmentRouter = Router();

assignmentRouter.use(requireAuth);

assignmentRouter.get('/', validate({ query: listAssignmentsQuerySchema }), listAssignmentsController);
assignmentRouter.post('/', validate({ body: createAssignmentSchema }), createAssignmentController);
assignmentRouter.patch(
  '/:id',
  validate({ params: idParamsSchema, body: updateAssignmentSchema }),
  updateAssignmentController,
);
assignmentRouter.delete('/:id', validate({ params: idParamsSchema }), deleteAssignmentController);

export { assignmentRouter };
