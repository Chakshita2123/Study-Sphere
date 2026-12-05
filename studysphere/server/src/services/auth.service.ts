import bcrypt from 'bcryptjs';
import { OAuth2Client } from 'google-auth-library';
import jwt, { type SignOptions } from 'jsonwebtoken';
import type { UserProfile } from '@shared/types/domain';
import { env } from '../config/env';
import { UserModel, toUserProfile } from '../models/User';
import { ApiError } from '../utils/ApiError';
import type {
  GoogleAuthInput,
  LoginInput,
  RegisterInput,
  UpdateProfileInput,
} from '../validators/auth.validator';

export interface AuthTokenPayload {
  sub: string;
  email: string;
}

export interface AuthResult {
  token: string;
  user: UserProfile;
}

export interface VerifiedGoogleIdentity {
  googleId: string;
  email: string;
  emailVerified: boolean;
  name?: string;
  avatarUrl?: string;
}

let cachedGoogleClient: OAuth2Client | null = null;
let cachedGoogleClientId = '';

function getGoogleOAuthClient(): OAuth2Client {
  const clientId = env.GOOGLE_CLIENT_ID.trim();
  if (!clientId) {
    throw new ApiError(
      503,
      'Google Sign-In is not configured on the server.',
      'GOOGLE_NOT_CONFIGURED',
    );
  }
  if (!cachedGoogleClient || cachedGoogleClientId !== clientId) {
    cachedGoogleClient = new OAuth2Client(clientId);
    cachedGoogleClientId = clientId;
  }
  return cachedGoogleClient;
}

export async function verifyGoogleIdToken(idToken: string): Promise<VerifiedGoogleIdentity> {
  const client = getGoogleOAuthClient();
  const audience = env.GOOGLE_CLIENT_ID.trim();

  let payload;
  try {
    const ticket = await client.verifyIdToken({ idToken, audience });
    payload = ticket.getPayload();
  } catch {
    throw ApiError.unauthorized('Invalid or expired Google sign-in token', 'INVALID_GOOGLE_TOKEN');
  }

  if (!payload || !payload.sub || !payload.email) {
    throw ApiError.unauthorized('Invalid Google sign-in token payload', 'INVALID_GOOGLE_TOKEN');
  }

  return {
    googleId: payload.sub,
    email: payload.email.toLowerCase().trim(),
    emailVerified: payload.email_verified === true,
    name: payload.name,
    avatarUrl: payload.picture,
  };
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
    authProvider: 'local',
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

  if (!user.passwordHash) {
    throw ApiError.badRequest(
      'This account uses Google Sign-In. Please click "Continue with Google" to sign in.',
      undefined,
      'USE_GOOGLE_LOGIN',
    );
  }

  const isMatch = await bcrypt.compare(input.password, user.passwordHash);
  if (!isMatch) {
    throw ApiError.unauthorized('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const profile = toUserProfile(user);
  const token = signAccessToken(profile.id, profile.email);
  return { token, user: profile };
}

export async function authenticateWithGoogle(
  input: GoogleAuthInput,
  verifyToken: (idToken: string) => Promise<VerifiedGoogleIdentity> = verifyGoogleIdToken,
): Promise<AuthResult> {
  const verified = await verifyToken(input.idToken);

  if (!verified.emailVerified) {
    throw ApiError.unauthorized(
      'Your Google account email must be verified to sign in.',
      'GOOGLE_EMAIL_UNVERIFIED',
    );
  }

  const normalizedEmail = verified.email.toLowerCase().trim();
  const safeAvatarUrl = verified.avatarUrl?.trim().slice(0, 500);

  const existingByGoogle = await UserModel.findOne({ googleId: verified.googleId });

  if (existingByGoogle) {
    if (!existingByGoogle.avatarUrl && safeAvatarUrl) {
      existingByGoogle.avatarUrl = safeAvatarUrl;
      await existingByGoogle.save();
    }
    const profile = toUserProfile(existingByGoogle);
    const token = signAccessToken(profile.id, profile.email);
    return { token, user: profile };
  }

  // Link to an existing email/password account if one exists
  const existingByEmail = await UserModel.findOne({ email: normalizedEmail }).select('+passwordHash');
  if (existingByEmail) {
    existingByEmail.googleId = verified.googleId;
    if (!existingByEmail.avatarUrl && safeAvatarUrl) {
      existingByEmail.avatarUrl = safeAvatarUrl;
    }
    existingByEmail.authProvider = existingByEmail.passwordHash ? 'both' : 'google';
    await existingByEmail.save();

    const profile = toUserProfile(existingByEmail);
    const token = signAccessToken(profile.id, profile.email);
    return { token, user: profile };
  }

  // Create a brand-new Google-authenticated user with default first-run preferences
  const fallbackName = normalizedEmail.split('@')[0] || 'Student';
  const rawName = verified.name?.trim() || fallbackName;
  const safeName = (rawName.length >= 2 ? rawName : `${rawName} Student`).slice(0, 80);

  const created = await UserModel.create({
    name: safeName,
    email: normalizedEmail,
    googleId: verified.googleId,
    ...(safeAvatarUrl ? { avatarUrl: safeAvatarUrl } : {}),
    authProvider: 'google',
    college: '',
    semester: '',
    timezone: input.timezone ?? env.DEFAULT_TIMEZONE,
  });

  const profile = toUserProfile(created);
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
