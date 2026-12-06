import { connectDatabase, disconnectDatabase } from './config/db';
import { env } from './config/env';
import { createApp } from './app';

async function bootstrap(): Promise<void> {
  await connectDatabase();

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.log(`StudySphere API listening on port ${env.PORT} (${env.NODE_ENV})`);
    console.log(`Allowed CORS origins: ${env.ALLOWED_ORIGINS.join(', ')}`);
  });

  const shutdown = async (signal: string) => {
    console.log(`Received ${signal}. Shutting down gracefully...`);
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((error) => {
  console.error('Failed to start StudySphere server:', error);
  process.exit(1);
});
