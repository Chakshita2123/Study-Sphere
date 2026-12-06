import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { createCorsOptions } from './config/cors';
import { env } from './config/env';
import { errorHandler, notFoundHandler } from './middlewares/error.middleware';
import { aiRouter } from './routes/ai.routes';
import { assignmentRouter } from './routes/assignment.routes';
import { attendanceRouter } from './routes/attendance.routes';
import { authRouter } from './routes/auth.routes';
import { dashboardRouter } from './routes/dashboard.routes';
import { examRouter } from './routes/exam.routes';
import { healthRouter } from './routes/health.routes';
import { noteRouter } from './routes/note.routes';
import { planRouter } from './routes/plan.routes';
import { sampleDataRouter } from './routes/sampleData.routes';
import { sessionRouter } from './routes/session.routes';
import { subjectRouter } from './routes/subject.routes';
import { timetableRouter } from './routes/timetable.routes';

function resolveClientDistDir(): string | null {
  const candidates = [
    path.resolve(process.cwd(), '../client/dist'),
    path.resolve(process.cwd(), 'client/dist'),
    path.resolve(__dirname, '../../../client/dist'),
    path.resolve(__dirname, '../../../../client/dist'),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, 'index.html'))) {
      return dir;
    }
  }
  return null;
}

export function createApp() {
  const app = express();

  const clientDistDir =
    env.SERVE_CLIENT === 'true' || (env.SERVE_CLIENT === 'auto' && env.NODE_ENV === 'production')
      ? resolveClientDistDir()
      : null;

  const corsMiddleware = cors(createCorsOptions(env.ALLOWED_ORIGINS));

  app.set('trust proxy', 1);
  app.use(corsMiddleware);
  app.options('*', corsMiddleware);
  app.use(
    helmet(
      clientDistDir
        ? {
            contentSecurityPolicy: {
              directives: {
                ...helmet.contentSecurityPolicy.getDefaultDirectives(),
                'script-src': ["'self'", "'unsafe-inline'", 'https://accounts.google.com'],
                'style-src': [
                  "'self'",
                  "'unsafe-inline'",
                  'https://fonts.googleapis.com',
                  'https://accounts.google.com',
                ],
                'font-src': ["'self'", 'https://fonts.gstatic.com', 'data:'],
                'frame-src': ["'self'", 'https://accounts.google.com'],
                'connect-src': ["'self'", 'https://accounts.google.com'],
                'img-src': ["'self'", 'data:', 'blob:', 'https://*.googleusercontent.com'],
              },
            },
          }
        : undefined,
    ),
  );
  app.use(express.json({ limit: '1mb' }));

  app.use('/health', healthRouter);
  app.use('/api/v1/health', healthRouter);
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/dashboard', dashboardRouter);
  app.use('/api/v1/subjects', subjectRouter);
  app.use('/api/v1/attendance', attendanceRouter);
  app.use('/api/v1/assignments', assignmentRouter);
  app.use('/api/v1/timetable', timetableRouter);
  app.use('/api/v1/exams', examRouter);
  app.use('/api/v1/plans', planRouter);
  app.use('/api/v1/sessions', sessionRouter);
  app.use('/api/v1/ai', aiRouter);
  app.use('/api/v1/notes', noteRouter);
  app.use('/api/v1/sample-data', sampleDataRouter);

  if (clientDistDir) {
    app.use(express.static(clientDistDir));
    app.get('*', (req, res, next) => {
      if (req.path === '/api' || req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(clientDistDir, 'index.html'));
    });
  }

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
