import type { UserProfile } from '@shared/types/domain';
import { ApiClientError, apiRequest } from './client';

export interface AuthPayload {
  token: string;
  user: UserProfile;
}

export interface RegisterPayload {
  name: string;
  email: string;
  password: string;
  college?: string;
  semester?: string;
  timezone?: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface GoogleAuthPayload {
  idToken: string;
  timezone?: string;
}

export interface UpdateProfilePayload {
  name?: string;
  college?: string;
  semester?: string;
  timezone?: string;
  defaultAttendanceTarget?: number;
  dailyStudyTargetHours?: number;
  onboardingCompleted?: boolean;
}

function validateAuthPayload(payload: unknown): AuthPayload {
  if (!payload || typeof payload !== 'object') {
    throw new ApiClientError(
      200,
      'Authentication response is invalid.',
      'INVALID_AUTH_RESPONSE',
    );
  }

  const record = payload as Record<string, unknown>;
  const token = typeof record.token === 'string' ? record.token.trim() : '';
  if (!token) {
    throw new ApiClientError(
      200,
      'Authentication response is missing an access token.',
      'MISSING_AUTH_TOKEN',
    );
  }

  if (!record.user || typeof record.user !== 'object') {
    throw new ApiClientError(
      200,
      'Authentication response is missing user profile data.',
      'INVALID_AUTH_RESPONSE',
    );
  }

  return {
    token,
    user: record.user as UserProfile,
  };
}

export async function registerApi(payload: RegisterPayload): Promise<AuthPayload> {
  const result = await apiRequest<AuthPayload>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return validateAuthPayload(result);
}

export async function loginApi(payload: LoginPayload): Promise<AuthPayload> {
  const result = await apiRequest<AuthPayload>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return validateAuthPayload(result);
}

export async function googleAuthApi(payload: GoogleAuthPayload): Promise<AuthPayload> {
  const result = await apiRequest<AuthPayload>('/auth/google', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return validateAuthPayload(result);
}

export function logoutApi(): Promise<{ loggedOut: boolean }> {
  return apiRequest<{ loggedOut: boolean }>('/auth/logout', {
    method: 'POST',
  });
}

export function getMeApi(): Promise<UserProfile> {
  return apiRequest<UserProfile>('/auth/me');
}

export function updateProfileApi(payload: UpdateProfilePayload): Promise<UserProfile> {
  return apiRequest<UserProfile>('/auth/profile', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}
