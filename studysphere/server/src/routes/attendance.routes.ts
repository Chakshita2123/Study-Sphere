import { Router } from 'express';
import {
  createAttendanceController,
  deleteAttendanceController,
  getAttendanceSummaryController,
  listAttendanceController,
  updateAttendanceController,
} from '../controllers/attendance.controller';
import { requireAuth } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import {
  createAttendanceSchema,
  listAttendanceQuerySchema,
  updateAttendanceSchema,
} from '../validators/attendance.validator';
import { idParamsSchema } from '../validators/subject.validator';

const attendanceRouter = Router();

attendanceRouter.use(requireAuth);

attendanceRouter.get('/summary', getAttendanceSummaryController);
attendanceRouter.get('/', validate({ query: listAttendanceQuerySchema }), listAttendanceController);
attendanceRouter.post('/', validate({ body: createAttendanceSchema }), createAttendanceController);
attendanceRouter.patch(
  '/:id',
  validate({ params: idParamsSchema, body: updateAttendanceSchema }),
  updateAttendanceController,
);
attendanceRouter.delete('/:id', validate({ params: idParamsSchema }), deleteAttendanceController);

export { attendanceRouter };
