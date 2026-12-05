import type { UserProfile } from '@shared/types/domain';
import { apiRequest } from './client';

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
}

export function registerApi(payload: RegisterPayload): Promise<AuthPayload> {
  return apiRequest<AuthPayload>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function loginApi(payload: LoginPayload): Promise<AuthPayload> {
  return apiRequest<AuthPayload>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function googleAuthApi(payload: GoogleAuthPayload): Promise<AuthPayload> {
  return apiRequest<AuthPayload>('/auth/google', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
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
