import { Router } from 'express';
import {
  clearSampleDataController,
  getSampleDataStatusController,
  loadSampleDataController,
} from '../controllers/sampleData.controller';
import { requireAuth } from '../middlewares/auth.middleware';

const sampleDataRouter = Router();

sampleDataRouter.use(requireAuth);
sampleDataRouter.get('/status', getSampleDataStatusController);
sampleDataRouter.post('/', loadSampleDataController);
sampleDataRouter.delete('/', clearSampleDataController);

export { sampleDataRouter };
