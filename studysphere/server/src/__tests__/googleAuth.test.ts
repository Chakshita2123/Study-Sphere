import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UserModel } from '../models/User';
import {
  authenticateWithGoogle,
  loginUser,
  type VerifiedGoogleIdentity,
} from '../services/auth.service';
import { ApiError } from '../utils/ApiError';

function createFakeUserDoc(overrides: Record<string, unknown>) {
  const now = new Date('2026-12-05T10:00:00.000Z');
  const doc: Record<string, unknown> = {
    _id: { toString: () => '507f1f77bcf86cd799439011' },
    name: 'Test Student',
    email: 'student@chitkara.edu.in',
    college: '',
    semester: '',
    timezone: 'Asia/Kolkata',
    defaultAttendanceTarget: 75,
    dailyStudyTargetHours: 4,
    authProvider: 'local',
    createdAt: now,
    updatedAt: now,
    save: vi.fn(async () => doc),
    ...overrides,
  };
  return doc;
}

describe('Google OAuth authentication service', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('creates a new user with Google profile defaults when no matching account exists', async () => {
    const findOneMock = vi.spyOn(UserModel, 'findOne');
    // 1st lookup by googleId -> null; 2nd lookup by email -> { select: () => null }
    findOneMock.mockResolvedValueOnce(null as never).mockReturnValueOnce({
      select: vi.fn().mockResolvedValueOnce(null),
    } as never);

    const createdDoc = createFakeUserDoc({
      name: 'Chakshita Google',
      email: 'chakshita.g@gmail.com',
      googleId: 'g_sub_123',
      avatarUrl: 'https://lh3.googleusercontent.com/avatar.png',
      authProvider: 'google',
    });
    const createMock = vi.spyOn(UserModel, 'create').mockResolvedValueOnce(createdDoc as never);

    const mockVerify = vi.fn(async (): Promise<VerifiedGoogleIdentity> => ({
      googleId: 'g_sub_123',
      email: 'chakshita.g@gmail.com',
      emailVerified: true,
      name: 'Chakshita Google',
      avatarUrl: 'https://lh3.googleusercontent.com/avatar.png',
    }));

    const result = await authenticateWithGoogle({ idToken: 'valid-google-id-token-12345' }, mockVerify);

    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'chakshita.g@gmail.com',
        googleId: 'g_sub_123',
        avatarUrl: 'https://lh3.googleusercontent.com/avatar.png',
        authProvider: 'google',
        college: '',
        semester: '',
      }),
    );
    expect(result.token.length).toBeGreaterThan(20);
    expect(result.user.email).toBe('chakshita.g@gmail.com');
    expect(result.user.avatarUrl).toBe('https://lh3.googleusercontent.com/avatar.png');
    expect(result.user.defaultAttendanceTarget).toBe(75);
    expect(result.user.dailyStudyTargetHours).toBe(4);
  });

  it('links an existing email/password account when email matches a verified Google account', async () => {
    const existingDoc = createFakeUserDoc({
      name: 'Existing Student',
      email: 'existing@chitkara.edu.in',
      passwordHash: '$2a$12$hashedpassword',
      authProvider: 'local',
    });

    const findOneMock = vi.spyOn(UserModel, 'findOne');
    findOneMock.mockResolvedValueOnce(null as never).mockReturnValueOnce({
      select: vi.fn().mockResolvedValueOnce(existingDoc),
    } as never);

    const mockVerify = vi.fn(async (): Promise<VerifiedGoogleIdentity> => ({
      googleId: 'g_sub_link_456',
      email: 'existing@chitkara.edu.in',
      emailVerified: true,
      name: 'Existing Student',
      avatarUrl: 'https://lh3.googleusercontent.com/linked.png',
    }));

    const result = await authenticateWithGoogle({ idToken: 'valid-google-id-token-67890' }, mockVerify);

    expect(existingDoc.googleId).toBe('g_sub_link_456');
    expect(existingDoc.avatarUrl).toBe('https://lh3.googleusercontent.com/linked.png');
    expect(existingDoc.authProvider).toBe('both');
    expect(existingDoc.save).toHaveBeenCalledTimes(1);
    expect(result.user.authProvider).toBe('both');
    expect(result.token.length).toBeGreaterThan(20);
  });

  it('rejects Google sign-in when email_verified is false', async () => {
    const findOneMock = vi.spyOn(UserModel, 'findOne');
    const createMock = vi.spyOn(UserModel, 'create');

    const mockVerify = vi.fn(async (): Promise<VerifiedGoogleIdentity> => ({
      googleId: 'g_sub_unverified',
      email: 'unverified@gmail.com',
      emailVerified: false,
      name: 'Unverified User',
    }));

    await expect(
      authenticateWithGoogle({ idToken: 'valid-token-unverified-email' }, mockVerify),
    ).rejects.toMatchObject({
      statusCode: 401,
      code: 'GOOGLE_EMAIL_UNVERIFIED',
    });
    expect(findOneMock).not.toHaveBeenCalled();
    expect(createMock).not.toHaveBeenCalled();
  });

  it('rejects invalid or expired Google ID tokens', async () => {
    const mockVerify = vi.fn(async () => {
      throw ApiError.unauthorized('Invalid or expired Google sign-in token', 'INVALID_GOOGLE_TOKEN');
    });

    await expect(
      authenticateWithGoogle({ idToken: 'bad-expired-google-token-value' }, mockVerify),
    ).rejects.toMatchObject({
      statusCode: 401,
      code: 'INVALID_GOOGLE_TOKEN',
    });
  });

  it('instructs Google-only users to use Google Sign-In if they try email/password login', async () => {
    const googleOnlyDoc = createFakeUserDoc({
      email: 'googleonly@gmail.com',
      googleId: 'g_sub_only',
      passwordHash: undefined,
      authProvider: 'google',
    });

    vi.spyOn(UserModel, 'findOne').mockReturnValueOnce({
      select: vi.fn().mockResolvedValueOnce(googleOnlyDoc),
    } as never);

    await expect(
      loginUser({ email: 'googleonly@gmail.com', password: 'SomePassword1' }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'USE_GOOGLE_LOGIN',
    });
  });
});
