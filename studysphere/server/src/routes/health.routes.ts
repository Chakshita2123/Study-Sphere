import { Router } from 'express';
import { getDatabaseStatus } from '../config/db';
import { env } from '../config/env';
import { sendSuccess } from '../utils/apiResponse';

const healthRouter = Router();

healthRouter.get('/', (_req, res) => {
  sendSuccess(res, {
    status: 'ok',
    service: 'studysphere-server',
    database: getDatabaseStatus(),
    defaultTimezone: env.DEFAULT_TIMEZONE,
    timestamp: new Date().toISOString(),
  });
});

export { healthRouter };
