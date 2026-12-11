import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { login as loginApi, register as registerApi } from '../api/auth';
import { configureApiClient, resetApiClientConfig } from '../api/client';
import type {
  AuthResponse,
  LoginRequest,
  RegisterRequest,
  User,
} from '../api/types';

export const AUTH_STORAGE_KEY = 'event_booking_auth';

interface AuthSession {
  token: string;
  user: User;
}

export interface AuthContextValue {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  login: (payload: LoginRequest) => Promise<AuthResponse>;
  register: (payload: RegisterRequest) => Promise<AuthResponse>;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function isValidUser(value: unknown): value is User {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.name === 'string' &&
    typeof candidate.email === 'string' &&
    (candidate.role === 'USER' || candidate.role === 'ADMIN')
  );
}

function readStoredSession(): AuthSession | null {
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== 'object' || parsed === null) {
      return null;
    }
    const session = parsed as Record<string, unknown>;
    if (
      typeof session.token !== 'string' ||
      session.token.trim() === '' ||
      !isValidUser(session.user)
    ) {
      return null;
    }
    return { token: session.token, user: session.user };
  } catch {
    return null;
  }
}

function writeStoredSession(session: AuthSession): void {
  try {
    window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(session));
  } catch {
    // Storage may be unavailable in private browsing or restricted contexts.
  }
}

function clearStoredSession(): void {
  try {
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
  } catch {
    // Ignore storage errors on cleanup.
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(() =>
    readStoredSession(),
  );
  const tokenRef = useRef<string | null>(session?.token ?? null);
  tokenRef.current = session?.token ?? null;

  const logout = useCallback(() => {
    tokenRef.current = null;
    setSession(null);
    clearStoredSession();
  }, []);

  const persistAuth = useCallback((result: AuthResponse) => {
    const nextSession: AuthSession = {
      token: result.token,
      user: result.user,
    };
    tokenRef.current = nextSession.token;
    setSession(nextSession);
    writeStoredSession(nextSession);
  }, []);

  const login = useCallback(
    async (payload: LoginRequest): Promise<AuthResponse> => {
      const result = await loginApi(payload);
      persistAuth(result);
      return result;
    },
    [persistAuth],
  );

  const register = useCallback(
    async (payload: RegisterRequest): Promise<AuthResponse> => {
      const result = await registerApi(payload);
      persistAuth(result);
      return result;
    },
    [persistAuth],
  );

  useLayoutEffect(() => {
    configureApiClient({
      getToken: () => tokenRef.current,
      onUnauthorized: logout,
    });
    return () => {
      resetApiClientConfig();
    };
  }, [logout]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      token: session?.token ?? null,
      isAuthenticated: session !== null,
      isAdmin: session?.user.role === 'ADMIN',
      login,
      register,
      logout,
    }),
    [session, login, register, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
