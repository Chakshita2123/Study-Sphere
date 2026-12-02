import { GoogleGenAI } from '@google/genai';
import { env } from './env';

let cachedClient: GoogleGenAI | null = null;

export function isGeminiConfigured(): boolean {
  return env.GEMINI_API_KEY.trim().length > 0;
}

export function getGeminiClient(): GoogleGenAI | null {
  if (!isGeminiConfigured()) {
    return null;
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
  }
  return cachedClient;
}

export function getGeminiModelName(): string {
  return env.GEMINI_MODEL;
}
