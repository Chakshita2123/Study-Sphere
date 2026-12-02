import type { Request, Response } from 'express';
import {
  getCurrentUser,
  loginUser,
  registerUser,
  updateUserProfile,
} from '../services/auth.service';
import { ApiError } from '../utils/ApiError';
import { sendSuccess } from '../utils/apiResponse';
import { asyncHandler } from '../utils/asyncHandler';
import type {
  LoginInput,
  RegisterInput,
  UpdateProfileInput,
} from '../validators/auth.validator';

export const registerController = asyncHandler(async (req: Request, res: Response) => {
  const result = await registerUser(req.body as RegisterInput);
  sendSuccess(res, result, { statusCode: 201, message: 'Account created successfully' });
});

export const loginController = asyncHandler(async (req: Request, res: Response) => {
  const result = await loginUser(req.body as LoginInput);
  sendSuccess(res, result, { message: 'Signed in successfully' });
});

export const logoutController = asyncHandler(async (_req: Request, res: Response) => {
  sendSuccess(res, { loggedOut: true }, { message: 'Signed out successfully' });
});

export const meController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) {
    throw ApiError.unauthorized();
  }
  const user = await getCurrentUser(req.user.id);
  sendSuccess(res, user);
});

export const updateProfileController = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) {
    throw ApiError.unauthorized();
  }
  const user = await updateUserProfile(req.user.id, req.body as UpdateProfileInput);
  sendSuccess(res, user, { message: 'Profile updated successfully' });
});
