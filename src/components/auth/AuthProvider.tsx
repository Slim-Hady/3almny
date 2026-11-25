"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  clearDemoModeFlag,
  enableDemoModeFlag,
  fetchCurrentUser,
  loginAccount,
  logoutAccount,
  readDemoModeFlag,
  registerAccount,
  type AuthClientResult,
} from "@/lib/auth/client";
import {
  DEMO_USER,
  type AuthUserResponse,
  type LoginInput,
  type RegisterInput,
  type SessionUser,
} from "@/lib/auth/types";

export type AuthStatus = "loading" | "authenticated" | "demo" | "unauthenticated";

export interface AuthContextValue {
  user: SessionUser | null;
  status: AuthStatus;
  register: (input: RegisterInput) => Promise<AuthClientResult<AuthUserResponse>>;
  login: (input: LoginInput) => Promise<AuthClientResult<AuthUserResponse>>;
  logout: () => Promise<void>;
  enterDemoMode: () => void;
  exitDemoMode: () => void;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [status, setStatus] = useState<AuthStatus>("loading");
  // Monotonic sequence guard ensures a slow in-flight GET /api/v1/auth/me cannot
  // overwrite a newer login, register, logout, or Demo Mode state transition.
  const authVersionRef = useRef(0);

  const refreshSession = useCallback(async () => {
    const version = ++authVersionRef.current;
    const result = await fetchCurrentUser();
    if (version !== authVersionRef.current) return;

    if (result.ok) {
      // Session Precedence: authenticated cookie always wins; clear stale demo flag.
      clearDemoModeFlag();
      setUser(result.data.user);
      setStatus("authenticated");
      return;
    }

    if (readDemoModeFlag()) {
      setUser(DEMO_USER);
      setStatus("demo");
      return;
    }

    setUser(null);
    setStatus("unauthenticated");
  }, []);

  useEffect(() => {
    let active = true;
    const version = ++authVersionRef.current;

    async function hydrate() {
      const result = await fetchCurrentUser();
      if (!active || version !== authVersionRef.current) return;

      if (result.ok) {
        clearDemoModeFlag();
        setUser(result.data.user);
        setStatus("authenticated");
        return;
      }

      if (readDemoModeFlag()) {
        setUser(DEMO_USER);
        setStatus("demo");
        return;
      }

      setUser(null);
      setStatus("unauthenticated");
    }

    void hydrate();

    return () => {
      active = false;
    };
  }, []);

  const register = useCallback(
    async (input: RegisterInput): Promise<AuthClientResult<AuthUserResponse>> => {
      const result = await registerAccount(input);
      if (result.ok) {
        authVersionRef.current += 1;
        clearDemoModeFlag();
        setUser(result.data.user);
        setStatus("authenticated");
      }
      return result;
    },
    []
  );

  const login = useCallback(
    async (input: LoginInput): Promise<AuthClientResult<AuthUserResponse>> => {
      const result = await loginAccount(input);
      if (result.ok) {
        authVersionRef.current += 1;
        clearDemoModeFlag();
        setUser(result.data.user);
        setStatus("authenticated");
      }
      return result;
    },
    []
  );

  const logout = useCallback(async () => {
    authVersionRef.current += 1;
    await logoutAccount();
    clearDemoModeFlag();
    setUser(null);
    setStatus("unauthenticated");
  }, []);

  const enterDemoMode = useCallback(() => {
    authVersionRef.current += 1;
    enableDemoModeFlag();
    setUser(DEMO_USER);
    setStatus("demo");
  }, []);

  const exitDemoMode = useCallback(() => {
    authVersionRef.current += 1;
    clearDemoModeFlag();
    setUser(null);
    setStatus("unauthenticated");
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      status,
      register,
      login,
      logout,
      enterDemoMode,
      exitDemoMode,
      refreshSession,
    }),
    [user, status, register, login, logout, enterDemoMode, exitDemoMode, refreshSession]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider.");
  }
  return ctx;
}
