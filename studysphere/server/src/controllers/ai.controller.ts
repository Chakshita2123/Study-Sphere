import type { Request, Response } from 'express';
import {
  explainTopicWithAi,
  generateQuizWithAi,
  summarizeTextWithAi,
} from '../services/aiAssistant.service';
import { ApiError } from '../utils/ApiError';
import { sendSuccess } from '../utils/apiResponse';
import { asyncHandler } from '../utils/asyncHandler';
import type { AiExplainBody, AiQuizBody, AiSummarizeBody } from '../validators/ai.validator';

export const explainTopicController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const result = await explainTopicWithAi(req.user.id, req.body as AiExplainBody);
  sendSuccess(res, result);
});

export const summarizeTextController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const result = await summarizeTextWithAi(req.user.id, req.body as AiSummarizeBody);
  sendSuccess(res, result);
});

export const generateQuizController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const result = await generateQuizWithAi(req.user.id, req.body as AiQuizBody);
  sendSuccess(res, result);
});
