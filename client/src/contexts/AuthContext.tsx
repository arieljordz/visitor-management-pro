// contexts/AuthContext.tsx
import React, { createContext, useCallback, useContext, useEffect, useReducer, type ReactNode } from "react";
import { authService } from "../services/auth.service";
import { setUnauthorizedHandler } from "@/lib/api";
import type { AuthState, AuthStatus, LoginRequest } from "../types/auth.types";
import type { User, UserRole } from "../types/user.types";

interface AuthContextType {
  user: User | null;
  status: AuthStatus;
  error: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  /** Signed out through "Logout", so the next sign-in starts fresh (see ProtectedRoute). */
  loggedOut: boolean;
  login: (credentials: LoginRequest) => Promise<void>;
  acceptInvite: (token: string, password: string, name?: string) => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
  /** Replace the signed-in user after a profile change. */
  setUser: (user: User) => void;
  hasRole: (...roles: UserRole[]) => boolean;
}

type AuthAction =
  | { type: "AUTH_LOADING" }
  | { type: "AUTH_SUCCESS"; payload: User }
  | { type: "AUTH_FAILURE"; payload: string }
  | { type: "AUTH_LOGOUT"; byUser?: boolean }
  | { type: "CLEAR_ERROR" };

// The session is restored on mount, so guards wait ("loading") instead of redirecting.
const initialState: AuthState = { user: null, status: "loading", error: null };

function authReducer(state: AuthState, action: AuthAction): AuthState {
  switch (action.type) {
    case "AUTH_LOADING":
      return { ...state, status: "loading", error: null };
    case "AUTH_SUCCESS":
      return { user: action.payload, status: "authenticated", error: null };
    case "AUTH_FAILURE":
      return { user: null, status: "error", error: action.payload };
    case "AUTH_LOGOUT":
      return { user: null, status: "unauthenticated", error: null, loggedOut: !!action.byUser };
    case "CLEAR_ERROR":
      return { ...state, error: null };
    default:
      return state;
  }
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [state, dispatch] = useReducer(authReducer, initialState);

  useEffect(() => {
    let cancelled = false;
    authService
      .initialize()
      .then((user) => {
        if (cancelled) return;
        dispatch(user ? { type: "AUTH_SUCCESS", payload: user } : { type: "AUTH_LOGOUT" });
      })
      .catch(() => !cancelled && dispatch({ type: "AUTH_LOGOUT" }));

    // A failed refresh anywhere in the app signs the user out.
    setUnauthorizedHandler(() => dispatch({ type: "AUTH_LOGOUT" }));
    return () => {
      cancelled = true;
      setUnauthorizedHandler(null);
    };
  }, []);

  // Login errors are shown inline by the form; the status stays "unauthenticated"/"error",
  // so the login page does not unmount while signing in.
  const login = useCallback(async (credentials: LoginRequest) => {
    try {
      const user = await authService.login(credentials);
      dispatch({ type: "AUTH_SUCCESS", payload: user });
    } catch (error) {
      dispatch({ type: "AUTH_FAILURE", payload: error instanceof Error ? error.message : "Login failed" });
      throw error;
    }
  }, []);

  const acceptInvite = useCallback(async (token: string, password: string, name?: string) => {
    const user = await authService.acceptInvite(token, password, name);
    dispatch({ type: "AUTH_SUCCESS", payload: user });
  }, []);

  const logout = useCallback(async () => {
    try {
      await authService.logout();
    } finally {
      dispatch({ type: "AUTH_LOGOUT", byUser: true });
    }
  }, []);

  const clearError = useCallback(() => dispatch({ type: "CLEAR_ERROR" }), []);
  const setUser = useCallback((user: User) => dispatch({ type: "AUTH_SUCCESS", payload: user }), []);
  const hasRole = useCallback(
    (...roles: UserRole[]) => !!state.user && roles.includes(state.user.role),
    [state.user],
  );

  const value: AuthContextType = {
    user: state.user,
    status: state.status,
    error: state.error,
    isLoading: state.status === "loading",
    isAuthenticated: state.status === "authenticated" && !!state.user,
    loggedOut: !!state.loggedOut,
    login,
    acceptInvite,
    logout,
    clearError,
    setUser,
    hasRole,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (context === undefined) throw new Error("useAuth must be used within an AuthProvider");
  return context;
};

export default AuthContext;
