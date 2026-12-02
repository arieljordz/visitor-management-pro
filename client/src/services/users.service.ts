// services/users.service.ts
import { api } from "@/lib/api";
import type { ListParams } from "@/types/api.types";
import type { User } from "@/types/user.types";

export type UserSortColumn = "createdAt" | "name" | "email" | "role";
export type UserInput = Pick<User, "name" | "email"> & Partial<Pick<User, "role" | "avatar">>;

export const usersService = {
  getAll: (params: ListParams<UserSortColumn> = {}) => api.page<User>("/users", { ...params }),
  getById: (id: string) => api.get<User>(`/users/${id}`),
  createUser: (payload: UserInput) => api.post<User>("/users", payload),
  updateUser: (id: string, payload: Partial<UserInput>) => api.put<User>(`/users/${id}`, payload),
  deleteUser: (id: string) => api.delete(`/users/${id}`),
  setStatus: (id: string, isActive: boolean) => api.patch<User>(`/users/${id}/toggle-status`, { isActive }),

  // Current user
  getProfile: () => api.get<User>("/users/profile"),
  updateProfile: (payload: Partial<Pick<User, "name" | "email" | "avatar">>) =>
    api.patch<User>("/users/profile", payload),
  changePassword: (payload: { currentPassword: string; newPassword: string; confirmNewPassword: string }) =>
    api.patch<null>("/users/change-password", payload),
  deleteAccount: (password: string) => api.delete("/users/account", { password }),
};

export default usersService;
