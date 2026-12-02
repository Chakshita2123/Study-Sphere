import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { UserModel } from '../models/User';
import { ApiError } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';
import type { AuthTokenPayload } from '../services/auth.service';

export const requireAuth: RequestHandler = asyncHandler(async (req, _res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw ApiError.unauthorized('Missing or invalid Authorization header', 'MISSING_TOKEN');
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    throw ApiError.unauthorized('Missing authentication token', 'MISSING_TOKEN');
  }

  const decoded = jwt.verify(token, env.JWT_SECRET) as Partial<AuthTokenPayload>;
  if (!decoded.sub) {
    throw ApiError.unauthorized('Invalid token payload', 'INVALID_TOKEN');
  }

  const user = await UserModel.findById(decoded.sub).select('email timezone').lean();
  if (!user) {
    throw ApiError.unauthorized('User account no longer exists', 'USER_NOT_FOUND');
  }

  req.user = {
    id: user._id.toString(),
    email: user.email,
    timezone: user.timezone || env.DEFAULT_TIMEZONE,
  };

  next();
});
