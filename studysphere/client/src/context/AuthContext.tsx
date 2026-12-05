import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { UserProfile } from '@shared/types/domain';
import {
  getMeApi,
  googleAuthApi,
  loginApi,
  logoutApi,
  registerApi,
  type GoogleAuthPayload,
  type LoginPayload,
  type RegisterPayload,
} from '../api/auth.api';
import {
  clearStoredToken,
  getStoredToken,
  setStoredToken,
  setUnauthorizedHandler,
  ApiClientError,
} from '../api/client';

interface AuthContextValue {
  user: UserProfile | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  apiUnreachable: boolean;
  login: (payload: LoginPayload) => Promise<UserProfile>;
  loginWithGoogle: (payload: GoogleAuthPayload) => Promise<UserProfile>;
  register: (payload: RegisterPayload) => Promise<UserProfile>;
  logout: () => Promise<void>;
  setUser: (user: UserProfile) => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUserState] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(getStoredToken()));
  const [apiUnreachable, setApiUnreachable] = useState<boolean>(false);

  const clearSession = useCallback(() => {
    clearStoredToken();
    setUserState(null);
    setApiUnreachable(false);
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => {
    setUnauthorizedHandler(clearSession);
    return () => setUnauthorizedHandler(null);
  }, [clearSession]);

  const refreshUser = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setUserState(null);
      setApiUnreachable(false);
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    try {
      const profile = await getMeApi();
      setUserState(profile);
      setApiUnreachable(false);
    } catch (err) {
      if (err instanceof ApiClientError && (err.status === 0 || err.status >= 500)) {
        setApiUnreachable(true);
      } else {
        clearSession();
      }
    } finally {
      setIsLoading(false);
    }
  }, [clearSession]);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const login = useCallback(async (payload: LoginPayload) => {
    const result = await loginApi(payload);
    setStoredToken(result.token);
    setUserState(result.user);
    setApiUnreachable(false);
    return result.user;
  }, []);

  const loginWithGoogle = useCallback(async (payload: GoogleAuthPayload) => {
    const result = await googleAuthApi(payload);
    setStoredToken(result.token);
    setUserState(result.user);
    setApiUnreachable(false);
    return result.user;
  }, []);

  const register = useCallback(async (payload: RegisterPayload) => {
    const result = await registerApi(payload);
    setStoredToken(result.token);
    setUserState(result.user);
    setApiUnreachable(false);
    return result.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      if (getStoredToken()) {
        await logoutApi();
      }
    } catch {
      // Clear local session even if server request fails
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const setUser = useCallback((nextUser: UserProfile) => {
    setUserState(nextUser);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isLoading,
      isAuthenticated: Boolean(user),
      apiUnreachable,
      login,
      loginWithGoogle,
      register,
      logout,
      setUser,
      refreshUser,
    }),
    [user, isLoading, apiUnreachable, login, loginWithGoogle, register, logout, setUser, refreshUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
