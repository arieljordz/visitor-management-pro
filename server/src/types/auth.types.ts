// src/types/auth.types.ts
import { Request } from "express";
import type { UserRole } from "./user.types";

export interface AuthUser {
  id: string;
  role: UserRole;
  name: string;
  email: string;
  siteId: string | null;
}

// Extend Request interface for authenticated requests
export interface AuthRequest extends Request {
  user?: AuthUser;
}
