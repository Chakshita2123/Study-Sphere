import bcrypt from 'bcryptjs';
import jwt, { type SignOptions } from 'jsonwebtoken';
import type { UserProfile } from '@shared/types/domain';
import { env } from '../config/env';
import { UserModel, toUserProfile } from '../models/User';
import { ApiError } from '../utils/ApiError';
import type { LoginInput, RegisterInput, UpdateProfileInput } from '../validators/auth.validator';

export interface AuthTokenPayload {
  sub: string;
  email: string;
}

export interface AuthResult {
  token: string;
  user: UserProfile;
}

function signAccessToken(userId: string, email: string): string {
  const payload: AuthTokenPayload = { sub: userId, email };
  const options: SignOptions = {
    expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
  };
  return jwt.sign(payload, env.JWT_SECRET, options);
}

export async function registerUser(input: RegisterInput): Promise<AuthResult> {
  const existing = await UserModel.findOne({ email: input.email }).lean();
  if (existing) {
    throw ApiError.conflict('An account with this email already exists', 'EMAIL_TAKEN');
  }

  const passwordHash = await bcrypt.hash(input.password, 12);
  const user = await UserModel.create({
    name: input.name,
    email: input.email,
    passwordHash,
    college: input.college ?? '',
    semester: input.semester ?? '',
    timezone: input.timezone ?? env.DEFAULT_TIMEZONE,
  });

  const profile = toUserProfile(user);
  const token = signAccessToken(profile.id, profile.email);
  return { token, user: profile };
}

export async function loginUser(input: LoginInput): Promise<AuthResult> {
  const user = await UserModel.findOne({ email: input.email }).select('+passwordHash');
  if (!user) {
    throw ApiError.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const isMatch = await bcrypt.compare(input.password, user.passwordHash);
  if (!isMatch) {
    throw ApiError.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const profile = toUserProfile(user);
  const token = signAccessToken(profile.id, profile.email);
  return { token, user: profile };
}

export async function getCurrentUser(userId: string): Promise<UserProfile> {
  const user = await UserModel.findById(userId);
  if (!user) {
    throw ApiError.notFound('User account not found', 'USER_NOT_FOUND');
  }
  return toUserProfile(user);
}

export async function updateUserProfile(
  userId: string,
  input: UpdateProfileInput,
): Promise<UserProfile> {
  const user = await UserModel.findByIdAndUpdate(
    userId,
    { $set: input },
    { new: true, runValidators: true },
  );

  if (!user) {
    throw ApiError.notFound('User account not found', 'USER_NOT_FOUND');
  }

  return toUserProfile(user);
}
