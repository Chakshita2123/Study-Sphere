import { Router } from 'express';
import {
  createTimetableController,
  deleteTimetableController,
  getTodayTimetableController,
  listTimetableController,
  updateTimetableController,
} from '../controllers/timetable.controller';
import { requireAuth } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import { idParamsSchema } from '../validators/subject.validator';
import {
  createTimetableSlotSchema,
  listTimetableQuerySchema,
  updateTimetableSlotSchema,
} from '../validators/timetable.validator';

const timetableRouter = Router();

timetableRouter.use(requireAuth);

timetableRouter.get('/today', getTodayTimetableController);
timetableRouter.get('/', validate({ query: listTimetableQuerySchema }), listTimetableController);
timetableRouter.post('/', validate({ body: createTimetableSlotSchema }), createTimetableController);
timetableRouter.patch(
  '/:id',
  validate({ params: idParamsSchema, body: updateTimetableSlotSchema }),
  updateTimetableController,
);
timetableRouter.delete('/:id', validate({ params: idParamsSchema }), deleteTimetableController);

export { timetableRouter };
