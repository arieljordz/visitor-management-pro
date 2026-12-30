// types/auth.types.ts
import type { User } from "@/types/user.types";

export interface LoginRequest {
  email: string;
  password: string;
}

export interface InvitePreview {
  name: string;
  email: string;
  role: User["role"];
  expiresAt: string;
}

export type AuthStatus = "loading" | "authenticated" | "unauthenticated" | "error";

export interface AuthState {
  user: User | null;
  status: AuthStatus;
  error: string | null;
  /** The user chose to log out, rather than the session ending by itself. */
  loggedOut?: boolean;
}
