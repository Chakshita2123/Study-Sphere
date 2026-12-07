import path from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, '../shared'),
    },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // Dummy values so modules that import config/env load without a real .env.
    // Tests never connect to MongoDB or call Gemini with these.
    env: {
      NODE_ENV: 'test',
      MONGODB_URI: 'mongodb://127.0.0.1:27017/studysphere-test',
      JWT_SECRET: 'test-only-jwt-secret-not-for-production',
      GEMINI_MODEL: 'gemini-test-model',
      GEMINI_API_KEY: '',
      GOOGLE_CLIENT_ID: 'test-client-id.apps.googleusercontent.com',
      CLIENT_URL: 'http://localhost:5173',
    },
  },
});
