// services/users.service.ts
import { api, requestEnvelope, setAccessToken } from "@/lib/api";
import type { ListParams } from "@/types/api.types";
import type { User, UserHost, UserRole, UserStatsOverview } from "@/types/user.types";

export type UserSortColumn = "createdAt" | "name" | "email" | "role" | "lastLoginAt";
export interface InviteInput {
  name: string;
  email: string;
  role: UserRole;
}
export interface OpenWork {
  upcomingVisits: number;
  pendingRequests: number;
}
export type UserUpdateInput = Partial<InviteInput>;

export const usersService = {
  // Admin
  getAll: (params: ListParams<UserSortColumn> & { role?: UserRole; isActive?: boolean } = {}) =>
    api.page<User>("/users", { ...params }),
  getById: (id: string) => api.get<User>(`/users/${id}`),
  stats: () => api.get<{ overview: UserStatsOverview }>("/users/stats"),
  invite: (payload: InviteInput) => api.post<User>("/users/invite", payload),
  resendInvite: (id: string) => api.post<User>(`/users/${id}/resend-invite`),
  updateUser: (id: string, payload: UserUpdateInput) => api.patch<User>(`/users/${id}`, payload),
  /** Deactivating also reports what the host still has open, so the admin can deal with it. */
  async setStatus(id: string, isActive: boolean) {
    const { data, meta } = await requestEnvelope<User>(`/users/${id}/status`, { method: "PATCH", body: { isActive } });
    return { user: data, openWork: meta as unknown as OpenWork | undefined };
  },

  // Admin and receptionist: active hosts for pickers
  getHosts: (params: ListParams<UserSortColumn> = {}) =>
    api.page<UserHost>("/users", { ...params, role: "host" }),

  // Current user
  getMe: () => api.get<User>("/users/me"),
  updateMe: (payload: Partial<Pick<User, "name" | "avatar">>) => api.patch<User>("/users/me", payload),
  /** The server revokes other sessions and returns a fresh token for this one. */
  async changePassword(payload: { currentPassword: string; newPassword: string; confirmNewPassword: string }) {
    const data = await api.patch<{ accessToken: string }>("/users/me/password", payload);
    setAccessToken(data.accessToken);
  },
};

export default usersService;
