import { Router } from 'express';
import { getDashboardController } from '../controllers/dashboard.controller';
import { requireAuth } from '../middlewares/auth.middleware';

const dashboardRouter = Router();

dashboardRouter.use(requireAuth);
dashboardRouter.get('/', getDashboardController);

export { dashboardRouter };
