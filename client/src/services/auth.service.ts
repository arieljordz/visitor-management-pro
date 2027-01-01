// services/auth.service.ts
import { api, getAccessToken, refreshAccessToken, setAccessToken } from "@/lib/api";
import type { InvitePreview, LoginRequest } from "@/types/auth.types";
import type { User } from "@/types/user.types";

interface SessionData {
  accessToken: string;
  user: User;
}

// Auth endpoints never go through the 401 -> refresh -> retry step.
const noRefresh = { skipRefresh: true } as const;

export const authService = {
  async login(credentials: LoginRequest): Promise<User> {
    const data = await api.post<SessionData>("/auth/login", credentials, noRefresh);
    setAccessToken(data.accessToken);
    return data.user;
  },

  async logout(): Promise<void> {
    try {
      await api.post("/auth/logout", undefined, noRefresh);
    } finally {
      setAccessToken(null);
    }
  },

  async getCurrentUser(): Promise<User> {
    const data = await api.get<{ user: User }>("/auth/me");
    return data.user;
  },

  refreshAccessToken,

  /** Restores the session on load from the httpOnly refresh cookie (the token lives in memory). */
  async initialize(): Promise<User | null> {
    if (!getAccessToken()) {
      // The refresh is a POST, so it is sent only once. Wait for the server with a GET first.
      await api.get("/health", undefined, noRefresh).catch(() => undefined);
      if (!(await refreshAccessToken())) return null;
    }
    try {
      return await this.getCurrentUser();
    } catch {
      setAccessToken(null);
      return null;
    }
  },

  forgotPassword: (email: string) =>
    api.post<null>("/auth/forgot-password", { email }, noRefresh),

  resetPassword: (token: string, password: string) =>
    api.post<null>("/auth/reset-password", { token, password }, noRefresh),

  getInvite: (token: string) => api.get<InvitePreview>(`/auth/invite/${token}`, undefined, noRefresh),

  async acceptInvite(token: string, password: string, name?: string): Promise<User> {
    const data = await api.post<SessionData>("/auth/accept-invite", { token, password, name }, noRefresh);
    setAccessToken(data.accessToken);
    return data.user;
  },
};

export default authService;
