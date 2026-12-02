// services/auth.service.ts
import { api, getAccessToken, refreshAccessToken, setAccessToken } from "@/lib/api";
import type { LoginRequest, RegisterRequest } from "@/types/auth.types";
import type { User } from "@/types/user.types";

interface SessionData {
  accessToken: string;
  user: User;
}

export const authService = {
  async login(credentials: LoginRequest): Promise<User> {
    const data = await api.post<SessionData>("/auth/login", credentials, { skipRefresh: true });
    setAccessToken(data.accessToken);
    return data.user;
  },

  async register(payload: RegisterRequest): Promise<User> {
    const data = await api.post<{ user: User }>("/auth/register", payload, { skipRefresh: true });
    return data.user;
  },

  async logout(): Promise<void> {
    try {
      await api.post("/auth/logout", undefined, { skipRefresh: true });
    } finally {
      setAccessToken(null);
    }
  },

  async getCurrentUser(): Promise<User> {
    const data = await api.get<{ user: User }>("/auth/me");
    return data.user;
  },

  refreshAccessToken,

  /**
   * Restores the session on app load. With no stored access token it still tries
   * the refresh cookie, so a reload keeps the user signed in.
   */
  async initialize(): Promise<User | null> {
    if (!getAccessToken() && !(await refreshAccessToken())) return null;
    try {
      return await this.getCurrentUser(); // a 401 here triggers one refresh + retry inside api.ts
    } catch {
      setAccessToken(null);
      return null;
    }
  },
};

export default authService;
