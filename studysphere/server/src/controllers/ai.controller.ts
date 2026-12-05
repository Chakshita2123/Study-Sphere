import type { Request, Response } from 'express';
import {
  explainTopicWithAi,
  generateQuizWithAi,
  summarizeTextWithAi,
  type UploadedMaterialInput,
} from '../services/aiAssistant.service';
import { ApiError } from '../utils/ApiError';
import { sendSuccess } from '../utils/apiResponse';
import { asyncHandler } from '../utils/asyncHandler';
import type { AiExplainBody, AiQuizBody, AiSummarizeBody } from '../validators/ai.validator';

function extractUploadedFile(req: Request): UploadedMaterialInput | undefined {
  if (!req.file) return undefined;
  return {
    buffer: req.file.buffer,
    originalName: req.file.originalname,
  };
}

export const explainTopicController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const result = await explainTopicWithAi(
    req.user.id,
    req.body as AiExplainBody,
    extractUploadedFile(req),
  );
  sendSuccess(res, result);
});

export const summarizeTextController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const result = await summarizeTextWithAi(
    req.user.id,
    req.body as AiSummarizeBody,
    extractUploadedFile(req),
  );
  sendSuccess(res, result);
});

export const generateQuizController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) throw ApiError.unauthorized();
  const result = await generateQuizWithAi(
    req.user.id,
    req.body as AiQuizBody,
    extractUploadedFile(req),
  );
  sendSuccess(res, result);
});
